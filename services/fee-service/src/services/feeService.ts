import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { HttpError } from '../lib/http';
import { publishPersistent } from '../lib/rabbit';

function feeStatus(paid: number, total: number) {
  if (paid <= 0) return 'PENDING';
  if (paid >= total) return 'PAID';
  return 'PARTIAL';
}

function mapFee(fee: {
  id: string;
  studentId: string;
  studentName: string;
  usn: string;
  academicYear: string;
  semester: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  status: string;
  feeStructure: { id: string; name: string; tuition: number; libraryFee: number; labFee: number; examFee: number; otherFee: number; totalAmount: number };
  payments?: Array<{ id: string; amount: number; method: string; status: PaymentStatus; transactionRef: string; receiptNumber: string; paidAt: Date | null; createdAt: Date }>;
}) {
  return {
    ...fee,
    payments: (fee.payments || []).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  };
}

export async function summaryFor(studentId: string) {
  const fees = await prisma.studentFee.findMany({
    where: { studentId },
    include: { feeStructure: true, payments: true },
    orderBy: { semester: 'desc' },
  });
  const totalAmount = fees.reduce((sum, fee) => sum + fee.totalAmount, 0);
  const paidAmount = fees.reduce((sum, fee) => sum + fee.paidAmount, 0);
  const pendingAmount = fees.reduce((sum, fee) => sum + fee.pendingAmount, 0);
  const recentPayments = fees.flatMap((fee) => fee.payments).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 8);
  return { studentId, totalAmount, paidAmount, pendingAmount, fees: fees.map(mapFee), recentPayments };
}

export async function allFees(q: string) {
  const fees = await prisma.studentFee.findMany({
    where: q
      ? {
          OR: [
            { studentName: { contains: q, mode: 'insensitive' } },
            { usn: { contains: q, mode: 'insensitive' } },
            { studentId: { contains: q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    include: { feeStructure: true, payments: true },
    orderBy: { usn: 'asc' },
  });
  const collected = fees.reduce((sum, fee) => sum + fee.paidAmount, 0);
  const pending = fees.reduce((sum, fee) => sum + fee.pendingAmount, 0);
  return { collected, pending, fees: fees.map(mapFee) };
}

export async function flushOutbox() {
  const pending = await prisma.outboxEvent.findMany({ where: { published: false }, orderBy: { createdAt: 'asc' }, take: 25 });
  for (const event of pending) {
    try {
      await publishPersistent(event.payload as { eventId: string });
      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: { published: true, publishedAt: new Date(), attempts: { increment: 1 }, lastError: null },
      });
      console.log(`Published ${event.eventType} ${event.id}`);
    } catch (error) {
      const message = (error as Error).message;
      console.error(`Outbox publish deferred for ${event.id}: ${message}`);
      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: { attempts: { increment: 1 }, lastError: message },
      });
      break;
    }
  }
}

const paySchema = z.object({
  studentFeeId: z.string().min(3),
  amount: z.coerce.number().int().positive(),
  method: z.enum(['UPI', 'CARD', 'NET_BANKING']),
});

export async function pay(studentId: string, body: unknown) {
  const data = paySchema.parse(body);
  const fee = await prisma.studentFee.findUnique({ where: { id: data.studentFeeId } });
  if (!fee) throw new HttpError(404, 'Fee record not found');
  if (fee.studentId !== studentId) throw new HttpError(403, 'You can only pay your own fees');
  if (data.amount > fee.pendingAmount) throw new HttpError(400, 'Amount exceeds the pending balance');

  const eventId = crypto.randomUUID();
  const paymentId = `PAY${Date.now().toString().slice(-8)}`;
  const receiptNumber = `RCP-${new Date().getFullYear()}-${paymentId.slice(-6)}`;
  const paidAt = new Date();
  const paidAmount = fee.paidAmount + data.amount;
  const pendingAmount = fee.totalAmount - paidAmount;
  const payload = {
    eventId,
    eventType: 'PaymentSuccessful',
    studentId,
    paymentId,
    amount: data.amount,
    receiptNumber,
    timestamp: paidAt.toISOString(),
  };

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        id: paymentId,
        studentId,
        studentFeeId: fee.id,
        amount: data.amount,
        method: data.method,
        status: 'SUCCESS',
        transactionRef: `${data.method}${Math.floor(10000000 + Math.random() * 89999999)}`,
        receiptNumber,
        paidAt,
      },
    });
    await tx.studentFee.update({
      where: { id: fee.id },
      data: { paidAmount, pendingAmount, status: feeStatus(paidAmount, fee.totalAmount) },
    });
    await tx.outboxEvent.create({
      data: { id: eventId, eventType: 'PaymentSuccessful', payload },
    });
    return created;
  });

  try {
    await flushOutbox();
  } catch (error) {
    console.error(`Payment ${payment.id} succeeded. Notification event remains in the outbox.`, error);
  }

  return {
    payment,
    message: 'Payment successful',
    event: { eventId, eventType: 'PaymentSuccessful', publishedWithoutWaitingForNotification: true },
  };
}

export async function receipt(id: string, current: { id: string; role: string }) {
  const payment = await prisma.payment.findUnique({ where: { id }, include: { studentFee: { include: { feeStructure: true } } } });
  if (!payment) throw new HttpError(404, 'Receipt not found');
  if (current.role !== 'ADMIN' && payment.studentId !== current.id) throw new HttpError(403, 'Forbidden');
  return payment;
}

const structureSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(3),
  department: z.string().min(2),
  semester: z.coerce.number().int(),
  academicYear: z.string().default('2025-26'),
  tuition: z.coerce.number().int().nonnegative(),
  libraryFee: z.coerce.number().int().nonnegative(),
  labFee: z.coerce.number().int().nonnegative(),
  examFee: z.coerce.number().int().nonnegative(),
  otherFee: z.coerce.number().int().nonnegative(),
});

function withTotal(data: z.infer<typeof structureSchema>) {
  const totalAmount = data.tuition + data.libraryFee + data.labFee + data.examFee + data.otherFee;
  return { ...data, totalAmount, department: data.department.toUpperCase(), id: data.id || `FEE-${data.department.toUpperCase()}-${data.semester}-${Date.now().toString().slice(-4)}` };
}

export async function structures() {
  return prisma.feeStructure.findMany({ orderBy: [{ department: 'asc' }, { semester: 'asc' }] });
}

export async function createStructure(body: unknown) {
  const data = withTotal(structureSchema.parse(body));
  return prisma.feeStructure.create({ data });
}

export async function updateStructure(id: string, body: unknown) {
  const existing = await prisma.feeStructure.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, 'Fee structure not found');
  const data = structureSchema.partial().parse(body);
  const merged = {
    name: data.name || existing.name,
    department: data.department || existing.department,
    semester: data.semester || existing.semester,
    academicYear: data.academicYear || existing.academicYear,
    tuition: data.tuition ?? existing.tuition,
    libraryFee: data.libraryFee ?? existing.libraryFee,
    labFee: data.labFee ?? existing.labFee,
    examFee: data.examFee ?? existing.examFee,
    otherFee: data.otherFee ?? existing.otherFee,
  };
  const totalAmount = merged.tuition + merged.libraryFee + merged.labFee + merged.examFee + merged.otherFee;
  return prisma.feeStructure.update({ where: { id }, data: { ...merged, totalAmount } });
}

export async function analytics() {
  const [fees, payments] = await Promise.all([
    prisma.studentFee.findMany(),
    prisma.payment.findMany({ where: { status: 'SUCCESS' } }),
  ]);
  const collected = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const pending = fees.reduce((sum, fee) => sum + fee.pendingAmount, 0);
  const monthlyMap = new Map<string, number>();
  for (const payment of payments) {
    const stamp = payment.paidAt || payment.createdAt;
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(stamp);
    monthlyMap.set(key, (monthlyMap.get(key) || 0) + payment.amount);
  }
  const monthly = [...monthlyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, amount]) => ({
      key,
      month: new Date(`${key}-01T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      amount,
    }));
  return { collected, pending, monthly, payments: payments.length };
}

export async function pendingOutbox() {
  return prisma.outboxEvent.count({ where: { published: false } });
}
