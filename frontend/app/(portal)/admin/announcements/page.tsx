'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { PageHeader, Spinner, useToast } from '@/components/ui';

export default function AnnouncementsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState({ title: '', message: '', audience: 'ALL', eventDate: '' });
  function load() { return api.get('/api/announcements').then((response) => setRows(response.data)); }
  useEffect(() => { load().catch((err) => toast(errorMessage(err), 'error')); }, []);
  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post('/api/announcements', { ...form, eventDate: form.eventDate || undefined });
      toast('Announcement published');
      setForm({ title: '', message: '', audience: 'ALL', eventDate: '' });
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }
  return (
    <div>
      <PageHeader eyebrow="Communications" title="Announcements" subtitle="Publishing notifies the selected audience inside the notification service." />
      <form className="card grid gap-3 p-5" onSubmit={create}>
        <input className="field" placeholder="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
        <textarea className="field h-28 py-3" placeholder="Message" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} required />
        <div className="grid gap-3 md:grid-cols-2">
          <select className="field" value={form.audience} onChange={(event) => setForm({ ...form, audience: event.target.value })}><option>ALL</option><option>STUDENT</option><option>FACULTY</option></select>
          <input className="field" type="datetime-local" value={form.eventDate} onChange={(event) => setForm({ ...form, eventDate: event.target.value })} />
        </div>
        <button className="btn btn-primary w-fit">Publish</button>
      </form>
      <div className="mt-4 space-y-3">{!rows.length ? <Spinner /> : rows.map((row) => <article key={row.id} className="card p-4"><p className="font-bold text-navy">{row.title}</p><p className="text-sm text-slate-600">{row.message}</p><p className="mt-2 text-xs text-slate-400">{row.audience} · {row.eventDate ? formatDate(row.eventDate) : 'No event date'}</p></article>)}</div>
    </div>
  );
}
