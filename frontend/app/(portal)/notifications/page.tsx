'use client';

import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ErrorState, PageHeader, Spinner, useToast } from '@/components/ui';

export default function NotificationsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  function load() {
    return api.get('/api/notifications', { params: { limit: 50 } }).then((response) => setRows(response.data)).finally(() => setLoaded(true));
  }
  useEffect(() => { load().catch((err) => setError(errorMessage(err))); }, []);

  async function read(id: string) {
    await api.patch(`/api/notifications/${id}/read`);
    await load();
  }
  async function readAll() {
    await api.post('/api/notifications/read-all');
    toast('All notifications marked read');
    await load();
  }

  if (error) return <ErrorState message={error} />;
  if (!loaded) return <Spinner />;
  const unread = rows.filter((row) => !row.isRead).length;
  return (
    <div>
      <PageHeader eyebrow="Inbox" title="Notifications" subtitle={`${unread} unread`} action={<button className="btn btn-ghost" onClick={readAll}>Mark all read</button>} />
      <div className="space-y-3">
        {rows.map((row) => (
          <button key={row.id} onClick={() => read(row.id)} className={`card block w-full p-4 text-left ${row.isRead ? '' : 'border-indigo-200'}`}>
            <div className="flex items-center justify-between"><p className="font-bold text-navy">{row.title}</p><span className="text-xs font-bold uppercase text-indigo-600">{row.type}</span></div>
            <p className="mt-1 text-sm text-slate-600">{row.message}</p>
            <p className="mt-2 text-xs text-slate-400">{formatDateTime(row.createdAt)} {row.isRead ? '' : '· Unread'}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
