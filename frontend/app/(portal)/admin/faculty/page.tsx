'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { Modal, PageHeader, Spinner, useToast } from '@/components/ui';

export default function AdminFacultyPage() {
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: 'Campus@123', phone: '', department: 'CSE', designation: 'Assistant Professor', cabin: '' });
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/api/faculty', { params: { role: 'FACULTY' } }).then((response) => setRows(response.data.users || [])).catch((err) => toast(errorMessage(err), 'error')).finally(() => setLoading(false)); }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post('/api/admin/faculty', form);
      toast('Faculty account created');
      setOpen(false);
      const response = await api.get('/api/faculty', { params: { role: 'FACULTY' } });
      setRows(response.data.users || []);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  return (
    <div>
      <PageHeader eyebrow="People" title="Faculty" subtitle="Faculty identities live in the user service. Course assignments live in the course service." action={<button className="btn btn-primary" onClick={() => setOpen(true)}>Add faculty</button>} />
      {loading ? <Spinner /> : <div className="card overflow-auto"><table className="data"><thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Designation</th><th>Cabin</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.email}</td><td>{row.department}</td><td>{row.designation}</td><td>{row.cabin || '—'}</td></tr>)}</tbody></table></div>}
      {open && <Modal title="New faculty member" onClose={() => setOpen(false)}><form className="grid gap-3" onSubmit={create}>
        <div className="grid grid-cols-2 gap-3"><input className="field" placeholder="First name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} required /><input className="field" placeholder="Last name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} required /></div>
        <input className="field" type="email" placeholder="Email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
        <input className="field" placeholder="Department" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} />
        <input className="field" placeholder="Designation" value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} />
        <input className="field" placeholder="Cabin" value={form.cabin} onChange={(event) => setForm({ ...form, cabin: event.target.value })} />
        <button className="btn btn-primary">Create account</button>
      </form></Modal>}
    </div>
  );
}
