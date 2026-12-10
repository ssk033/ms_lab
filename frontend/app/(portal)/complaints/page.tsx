'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { ErrorState, PageHeader, Spinner, statusBadge, useToast } from '@/components/ui';

const categories = ['Academic', 'Infrastructure', 'Hostel', 'Fees', 'Library', 'Examination', 'Other'];

export default function ComplaintsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ category: 'Infrastructure', subject: '', description: '', priority: 'MEDIUM' });
  const [selected, setSelected] = useState<any>(null);

  function load() {
    return api.get('/api/complaints').then((response) => setRows(response.data));
  }
  useEffect(() => { load().catch((err) => setError(errorMessage(err))); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const profile = await api.get('/api/students/me');
      await api.post('/api/complaints', { ...form, studentName: profile.data.name, usn: profile.data.usn });
      toast('Complaint submitted');
      setForm({ ...form, subject: '', description: '' });
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  async function update(id: string, status: string) {
    try {
      await api.patch(`/api/complaints/${id}`, { status });
      toast('Status updated');
      await load();
      const response = await api.get(`/api/complaints/${id}`);
      setSelected(response.data);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (error) return <ErrorState message={error} />;
  return (
    <div>
      <PageHeader eyebrow="Support" title="Complaints" subtitle={user?.role === 'STUDENT' ? 'Submit a request and follow its status.' : 'Review and update campus complaints.'} />
      <div className="grid gap-4 lg:grid-cols-5">
        {user?.role === 'STUDENT' && (
          <form className="card space-y-3 p-5 lg:col-span-2" onSubmit={submit}>
            <select className="field" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{categories.map((item) => <option key={item}>{item}</option>)}</select>
            <select className="field" value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}><option>LOW</option><option>MEDIUM</option><option>HIGH</option></select>
            <input className="field" placeholder="Subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required />
            <textarea className="field h-32 py-3" placeholder="Describe the issue" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required />
            <button className="btn btn-primary w-full">Submit complaint</button>
          </form>
        )}
        <div className={user?.role === 'STUDENT' ? 'lg:col-span-3' : 'lg:col-span-5'}>
          {rows.length === 0 ? <p className="text-sm text-slate-500">No complaints yet.</p> : (
            <div className="grid gap-3">
              {rows.map((row) => (
                <button key={row.id} className="card p-4 text-left" onClick={() => setSelected(row)}>
                  <div className="flex items-center justify-between gap-3"><p className="font-bold text-navy">{row.subject}</p>{statusBadge(row.status)}</div>
                  <p className="mt-1 text-sm text-slate-500">{row.category} · {row.studentName} · {formatDateTime(row.createdAt)}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {selected && (
        <div className="card mt-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-lg font-bold text-navy">{selected.subject}</p><p className="text-sm text-slate-500">{selected.id} · {selected.category} · {selected.priority}</p></div>
            {statusBadge(selected.status)}
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-600">{selected.description}</p>
          {user?.role !== 'STUDENT' && (
            <div className="mt-4 flex gap-2">
              {['UNDER_REVIEW', 'RESOLVED', 'REJECTED'].map((status) => <button key={status} className="btn btn-ghost h-9" onClick={() => update(selected.id, status)}>{status.replaceAll('_', ' ')}</button>)}
            </div>
          )}
          <div className="mt-4 space-y-2">
            {(selected.comments || []).map((comment: any) => <div key={comment.id} className="rounded-2xl bg-slate-50 px-3 py-2 text-sm"><p className="font-semibold">{comment.authorName} · {comment.authorRole}</p><p>{comment.message}</p></div>)}
          </div>
        </div>
      )}
    </div>
  );
}
