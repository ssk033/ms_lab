'use client';

import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorState, PageHeader, Spinner } from '@/components/ui';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TimetablePage() {
  const { user } = useAuth();
  const [data, setData] = useState<{ today: string; entries: Array<Record<string, string | boolean>> } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const path = user?.role === 'ADMIN' ? '/api/timetable' : '/api/timetable/me';
    api.get(path).then((response) => setData(response.data)).catch((err) => setError(errorMessage(err)));
  }, [user]);
  if (error) return <ErrorState message={error} />;
  if (!data) return <Spinner />;
  const slots = [...new Set(data.entries.map((entry) => String(entry.startTime)))].sort();
  return (
    <div>
      <PageHeader eyebrow="Schedule" title="Weekly timetable" subtitle={`Today is ${data.today}. Times follow Asia/Kolkata.`} />
      <div className="card overflow-auto">
        <table className="data min-w-[860px]">
          <thead><tr><th>Time</th>{days.map((day) => <th key={day} className={day === data.today ? '!text-indigo-700' : ''}>{day}</th>)}</tr></thead>
          <tbody>
            {slots.map((slot) => (
              <tr key={slot}>
                <td className="font-semibold">{slot}</td>
                {days.map((day) => {
                  const entry = data.entries.find((item) => item.dayOfWeek === day && item.startTime === slot);
                  const today = day === data.today;
                  return (
                    <td key={day} className={today ? 'bg-indigo-50/60' : ''}>
                      {entry ? <div><p className="font-semibold text-navy">{String(entry.courseCode)}</p><p className="text-xs text-slate-500">{String(entry.subjectName)}</p><p className="text-xs text-slate-400">{String(entry.room)} · {String(entry.facultyName)}</p></div> : <span className="text-slate-300">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
