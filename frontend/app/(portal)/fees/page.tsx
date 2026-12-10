'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, inr } from '@/lib/format';
import { ErrorState, Modal, PageHeader, Spinner, statusBadge, useToast } from '@/components/ui';

export default function FeesPage() {
  const toast = useToast();
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);
  const [method, setMethod] = useState<'UPI' | 'CARD' | 'NET_BANKING'>('UPI');
  const [amount, setAmount] = useState(0);
  const [feeId, setFeeId] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    return api.get('/api/fees/me/summary').then((response) => {
      setSummary(response.data);
      const pending = response.data.fees?.find((fee: { pendingAmount: number }) => fee.pendingAmount > 0);
      if (pending) {
        setFeeId(pending.id);
        setAmount(pending.pendingAmount);
      }
    });
  }

  useEffect(() => { load().catch((err) => setError(errorMessage(err))); }, []);

  async function pay(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post('/api/fees/pay', { studentFeeId: feeId, amount: Number(amount), method });
      toast('Payment successful. A confirmation will appear in notifications.');
      setOpen(false);
      await load();
      setTimeout(() => api.get('/api/notifications', { params: { limit: 1 } }).catch(() => undefined), 1200);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function openReceipt(id: string) {
    const response = await api.get(`/api/fees/payments/${id}`);
    setReceipt(response.data);
  }

  if (error) return <ErrorState message={error} />;
  if (!summary) return <Spinner />;
  return (
    <div>
      <PageHeader eyebrow="Finance" title="Fees & payments" subtitle="Payments are simulated. A successful payment publishes PaymentSuccessful for the notification service." action={<button className="btn btn-primary" onClick={() => setOpen(true)} disabled={!feeId}>Pay now</button>} />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5"><p className="text-sm text-slate-500">Semester fee</p><p className="mt-2 text-2xl font-extrabold text-navy">{inr(summary.totalAmount)}</p></div>
        <div className="card p-5"><p className="text-sm text-slate-500">Paid</p><p className="mt-2 text-2xl font-extrabold text-emerald-700">{inr(summary.paidAmount)}</p></div>
        <div className="card p-5"><p className="text-sm text-slate-500">Pending</p><p className="mt-2 text-2xl font-extrabold text-amber-700">{inr(summary.pendingAmount)}</p></div>
      </div>
      <div className="card mt-4 overflow-hidden">
        <table className="data"><thead><tr><th>Date</th><th>Receipt</th><th>Method</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>{summary.recentPayments.map((payment: any) => (
            <tr key={payment.id}><td>{formatDateTime(payment.paidAt || payment.createdAt)}</td><td>{payment.receiptNumber}</td><td>{payment.method}</td><td>{inr(payment.amount)}</td><td>{statusBadge(payment.status)}</td><td>{payment.status === 'SUCCESS' && <button className="text-sm font-semibold text-indigo-600" onClick={() => openReceipt(payment.id)}>Receipt</button>}</td></tr>
          ))}</tbody>
        </table>
      </div>
      {open && (
        <Modal title="Simulated checkout" onClose={() => setOpen(false)}>
          <form className="space-y-3" onSubmit={pay}>
            <label className="text-sm text-slate-600">Amount<input className="field mt-1" type="number" min={1} value={amount} onChange={(event) => setAmount(Number(event.target.value))} /></label>
            <label className="text-sm text-slate-600">Method
              <select className="field mt-1" value={method} onChange={(event) => setMethod(event.target.value as 'UPI' | 'CARD' | 'NET_BANKING')}>
                <option value="UPI">UPI</option><option value="CARD">Card</option><option value="NET_BANKING">Net banking</option>
              </select>
            </label>
            <p className="text-xs text-slate-500">No real money moves. The fee service records success even if notifications are delayed.</p>
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Processing…' : `Pay ${inr(amount)}`}</button>
          </form>
        </Modal>
      )}
      {receipt && (
        <Modal title="Payment receipt" onClose={() => setReceipt(null)}>
          <div className="receipt space-y-2 text-sm">
            <p className="text-lg font-extrabold text-navy">CAMPUS360</p>
            <p>Receipt {receipt.receiptNumber}</p>
            <p>Payment {receipt.id}</p>
            <p>Amount {inr(receipt.amount)}</p>
            <p>Method {receipt.method}</p>
            <p>Status {receipt.status}</p>
            <p>Date {formatDateTime(receipt.paidAt)}</p>
            <p>Reference {receipt.transactionRef}</p>
            <button className="btn btn-ghost mt-3" onClick={() => window.print()}>Print / save PDF</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
