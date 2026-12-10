'use client';

import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ErrorState, PageHeader, Spinner, statusBadge } from '@/components/ui';

export default function HealthPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    api.get('/api/admin/health').then((response) => { setData(response.data); setError(''); }).catch((err) => setError(errorMessage(err))).finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data || loading && !data) return <Spinner label="Checking services" />;
  const attendance = data.services.find((service: any) => service.key === 'attendance-service');
  return (
    <div>
      <PageHeader eyebrow="Resilience" title="System health" subtitle={`Last checked ${formatDateTime(data.checkedAt)}`} action={<button className="btn btn-navy" onClick={load}>Refresh</button>} />
      {attendance && attendance.status !== 'UP' && <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">Attendance service is {attendance.status}. Other campus modules keep serving traffic.</div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.services.map((service: any) => (
          <article key={service.key} className="card p-5">
            <div className="flex items-center justify-between"><h2 className="font-bold text-navy">{service.name}</h2>{statusBadge(service.status)}</div>
            <p className="mt-3 text-sm text-slate-500">{service.details}</p>
            <p className="mt-2 text-xs text-slate-400">Endpoint {service.endpoint} · {service.latencyMs ?? '—'} ms · {formatDateTime(service.checkedAt)}</p>
            {service.extra?.queue && <p className="mt-2 text-xs text-slate-500">Queue {service.extra.queue}: {service.extra.messages ?? '—'} messages, {service.extra.consumers ?? '—'} consumers</p>}
          </article>
        ))}
      </div>
    </div>
  );
}
