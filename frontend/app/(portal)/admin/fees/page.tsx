'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { inr } from '@/lib/format';
import { Modal, PageHeader, Spinner, statusBadge, useToast } from '@/components/ui';

export default function AdminFeesPage() {
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [structures, setStructures] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', department: 'CSE', semester: 5, tuition: 50000, libraryFee: 3000, labFee: 5000, examFee: 2000, otherFee: 1000 });

  function load() {
    return Promise.all([api.get('/api/fees'), api.get('/api/fees/structures')]).then(([fees, structureRes]) => {
      setData(fees.data);
      setStructures(structureRes.data);
    });
  }
  useEffect(() => { load().catch((err) => toast(errorMessage(err), 'error')); }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post('/api/fees/structures', form);
      toast('Fee structure saved');
      setOpen(false);
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (!data) return <Spinner />;
  return (
    <div>
      <PageHeader eyebrow="Finance" title="Fee desk" subtitle={`Collected ${inr(data.collected)} · Pending ${inr(data.pending)}`} action={<button className="btn btn-primary" onClick={() => setOpen(true)}>New structure</button>} />
      <div className="card overflow-auto"><table className="data"><thead><tr><th>Student</th><th>USN</th><th>Total</th><th>Paid</th><th>Pending</th><th>Status</th></tr></thead>
        <tbody>{data.fees.map((fee: any) => <tr key={fee.id}><td>{fee.studentName}</td><td>{fee.usn}</td><td>{inr(fee.totalAmount)}</td><td>{inr(fee.paidAmount)}</td><td>{inr(fee.pendingAmount)}</td><td>{statusBadge(fee.status)}</td></tr>)}</tbody></table></div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">{structures.map((structure) => <div key={structure.id} className="card p-4"><p className="font-bold text-navy">{structure.name}</p><p className="text-sm text-slate-500">{structure.department} · Semester {structure.semester} · {inr(structure.totalAmount)}</p></div>)}</div>
      {open && <Modal title="Fee structure" onClose={() => setOpen(false)}><form className="grid grid-cols-2 gap-3" onSubmit={create}>
        <input className="field col-span-2" placeholder="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        <input className="field" placeholder="Department" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} />
        <input className="field" type="number" value={form.semester} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) })} />
        {(['tuition', 'libraryFee', 'labFee', 'examFee', 'otherFee'] as const).map((key) => <input key={key} className="field" type="number" placeholder={key} value={(form as any)[key]} onChange={(event) => setForm({ ...form, [key]: Number(event.target.value) })} />)}
        <button className="btn btn-primary col-span-2">Save structure</button>
      </form></Modal>}
    </div>
  );
}
