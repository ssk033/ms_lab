'use client';

import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ErrorState, PageHeader, Spinner } from '@/components/ui';

export default function ActivityPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/api/admin/activity').then((response) => setRows(response.data)).catch((err) => setError(errorMessage(err))); }, []);
  if (error) return <ErrorState message={error} />;
  if (!rows.length && !error) return <Spinner />;
  return (
    <div>
      <PageHeader eyebrow="Audit" title="System activity" subtitle="Sign-ins and account changes recorded by the user service." />
      <div className="card overflow-auto"><table className="data"><thead><tr><th>When</th><th>Action</th><th>User</th><th>Details</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}><td>{formatDateTime(row.createdAt)}</td><td>{row.action}</td><td>{row.user ? `${row.user.name} · ${row.user.role}` : '—'}</td><td>{row.details || '—'}</td></tr>)}</tbody></table></div>
    </div>
  );
}
