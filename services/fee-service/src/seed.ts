import fs from 'fs';
import path from 'path';
import { PaymentStatus, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Student = { id: string; firstName: string; lastName: string; usn: string; department: string; semester: number };
type Structure = { id: string; name: string; department: string; semester: number; tuition: number; libraryFee: number; labFee: number; examFee: number; otherFee: number; totalAmount: number };
type PaymentSeed = { id: string; amount: number; method: string; status: PaymentStatus; paidAt: string; receiptNumber: string; transactionRef: string };
type Catalog = {
  academicYear: string;
  students: Student[];
  feeStructures: Structure[];
  feeOverrides: Record<string, { paidAmount: number; payments: PaymentSeed[] }>;
};

function loadCatalog(): Catalog {
  const candidates = [
    path.join(process.cwd(), 'catalog.json'),
    path.join(process.cwd(), '..', '..', 'infrastructure', 'seed-data', 'catalog.json'),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) throw new Error('catalog.json not found');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function statusFor(paid: number, total: number) {
  if (paid <= 0) return 'PENDING';
  if (paid >= total) return 'PAID';
  return 'PARTIAL';
}

async function main() {
  if ((await prisma.studentFee.count()) > 0) {
    console.log('fee-service seed skipped; data already exists');
    return;
  }
  const catalog = loadCatalog();
  await prisma.feeStructure.createMany({
    data: catalog.feeStructures.map((structure) => ({ ...structure, academicYear: catalog.academicYear })),
  });

  for (const student of catalog.students) {
    const structure = catalog.feeStructures.find((item) => item.department === student.department && item.semester === student.semester);
    if (!structure) continue;
    const override = catalog.feeOverrides[student.id];
    const number = Number(student.id.replace(/\D/g, '')) || 1;
    const ratio = number % 3 === 0 ? 1 : number % 3 === 1 ? 0.5 : 0;
    const paidAmount = override ? override.paidAmount : Math.round((structure.totalAmount * ratio) / 100) * 100;
    const pendingAmount = Math.max(structure.totalAmount - paidAmount, 0);
    const fee = await prisma.studentFee.create({
      data: {
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`.trim(),
        usn: student.usn,
        feeStructureId: structure.id,
        academicYear: catalog.academicYear,
        semester: student.semester,
        totalAmount: structure.totalAmount,
        paidAmount,
        pendingAmount,
        status: statusFor(paidAmount, structure.totalAmount),
      },
    });
    if (override) {
      await prisma.payment.createMany({
        data: override.payments.map((payment) => ({
          id: payment.id,
          studentId: student.id,
          studentFeeId: fee.id,
          amount: payment.amount,
          method: payment.method,
          status: payment.status,
          transactionRef: payment.transactionRef,
          receiptNumber: payment.receiptNumber,
          paidAt: new Date(payment.paidAt),
        })),
      });
    } else if (paidAmount > 0) {
      const month = 7 + (number % 5);
      await prisma.payment.create({
        data: {
          id: `PAY${1000 + number}`,
          studentId: student.id,
          studentFeeId: fee.id,
          amount: paidAmount,
          method: number % 2 === 0 ? 'UPI' : 'NET_BANKING',
          status: 'SUCCESS',
          transactionRef: `SEED${100000 + number}`,
          receiptNumber: `RCP-2026-${String(1000 + number)}`,
          paidAt: new Date(Date.UTC(2026, month, 5 + (number % 20), 4, 0, 0)),
        },
      });
    }
  }
  console.log('fee-service seeded fee structures, student fees, and payments');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
