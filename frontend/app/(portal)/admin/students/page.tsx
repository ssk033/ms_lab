'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { Modal, PageHeader, Spinner, useToast } from '@/components/ui';

const blank = { firstName: '', lastName: '', email: '', password: 'Campus@123', phone: '', usn: '', departmentId: 'CSE', semester: 1, section: 'A', batch: '2025-29', cgpa: 0, admissionYear: 2025, address: '' };

export default function AdminStudentsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [loading, setLoading] = useState(true);

  function load(q = query) {
    setLoading(true);
    api.get('/api/students', { params: { q } }).then((response) => setRows(response.data)).catch((err) => toast(errorMessage(err), 'error')).finally(() => setLoading(false));
  }
  useEffect(() => { load(''); }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post('/api/admin/students', form);
      toast('Student created');
      setOpen(false);
      load('');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Registry" title="Students" subtitle="Accounts are created in the user service and academic profiles in the student service." action={<button className="btn btn-primary" onClick={() => setOpen(true)}>Add student</button>} />
      <div className="mb-4 flex gap-2"><input className="field max-w-sm" placeholder="Search name or USN" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="btn btn-ghost" onClick={() => load(query)}>Search</button></div>
      {loading ? <Spinner /> : (
        <div className="card overflow-auto"><table className="data"><thead><tr><th>USN</th><th>Name</th><th>Department</th><th>Sem</th><th>Section</th><th>CGPA</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}><td>{row.usn}</td><td>{row.name}</td><td>{row.department?.code}</td><td>{row.semester}</td><td>{row.section}</td><td>{row.cgpa}</td></tr>)}{rows.length === 0 && <tr><td colSpan={6}>No students found.</td></tr>}</tbody></table></div>
      )}
      {open && <Modal title="New student" onClose={() => setOpen(false)}>
        <form className="grid grid-cols-2 gap-3" onSubmit={create}>
          {(['firstName', 'lastName', 'email', 'phone', 'usn', 'batch', 'address'] as const).map((key) => <input key={key} className="field" placeholder={key} value={(form as any)[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required={key !== 'phone' && key !== 'address'} />)}
          <select className="field" value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })}>{['CSE', 'ISE', 'ECE', 'ME', 'AIML'].map((code) => <option key={code}>{code}</option>)}</select>
          <input className="field" type="number" value={form.semester} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) })} />
          <input className="field" value={form.section} onChange={(event) => setForm({ ...form, section: event.target.value })} />
          <input className="field" type="number" step="0.01" value={form.cgpa} onChange={(event) => setForm({ ...form, cgpa: Number(event.target.value) })} />
          <button className="btn btn-primary col-span-2">Create student</button>
        </form>
      </Modal>}
    </div>
  );
}
