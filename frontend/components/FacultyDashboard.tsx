'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, CalendarClock, ClipboardCheck, Users } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { greeting } from '@/lib/format';
import { ErrorState, PageHeader, Spinner, StatCard, statusBadge } from './ui';

export function FacultyDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<{
    teaching?: { assignedCourses: Array<{ id: string; code: string; name: string; section: string; students: number; credits: number }>; studentCount: number; todayClasses: Array<{ id: string; courseCode: string; subjectName: string; startTime: string; room: string; section: string }> };
    attendance?: { sessionsMarked: number; todaySessions: number };
    complaints?: { active: number; total: number };
    errors?: Record<string, string>;
  } | null>(null);
  const [complaints, setComplaints] = useState<Array<{ id: string; subject: string; status: string; studentName: string }>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/api/faculty/overview'),
      api.get('/api/complaints'),
    ]).then(([overview, complaintRes]) => {
      setData(overview.data);
      setComplaints(complaintRes.data.slice(0, 5));
    }).catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) return <Spinner />;
  const teaching = data.teaching;

  return (
    <div>
      <PageHeader eyebrow="Faculty overview" title={greeting(user?.name || 'Professor')} subtitle={`${user?.designation || 'Faculty'} · ${user?.department || 'Campus'}`} action={<Link className="btn btn-primary" href="/attendance">Mark attendance</Link>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<Users size={18} />} label="Students in my courses" value={teaching ? String(teaching.studentCount) : '—'} tone="indigo" />
        <StatCard icon={<BookOpen size={18} />} label="Assigned courses" value={teaching ? String(teaching.assignedCourses.length) : '—'} tone="navy" />
        <StatCard icon={<CalendarClock size={18} />} label="Today's classes" value={teaching ? String(teaching.todayClasses.length) : '—'} tone="green" />
        <StatCard icon={<ClipboardCheck size={18} />} label="Open complaints" value={data.complaints ? String(data.complaints.active) : '—'} hint={data.errors?.complaints} tone="amber" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-bold text-navy">Assigned courses</h2>
          <div className="mt-4 space-y-3">
            {teaching?.assignedCourses.map((course) => (
              <div key={`${course.id}-${course.section}`} className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <div><p className="font-semibold">{course.code} · {course.name}</p><p className="text-xs text-slate-500">Section {course.section} · {course.credits} credits · {course.students} students</p></div>
              </div>
            ))}
            {!teaching && <p className="text-sm text-amber-700">Course service is temporarily unavailable.</p>}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold text-navy">Today</h2>
          <div className="mt-4 space-y-3">
            {teaching?.todayClasses.map((item) => <div key={item.id} className="rounded-2xl border border-slate-100 px-4 py-3"><p className="font-semibold">{item.startTime} · {item.courseCode}</p><p className="text-sm text-slate-500">{item.subjectName} · {item.room} · Section {item.section}</p></div>)}
            {teaching && teaching.todayClasses.length === 0 && <p className="text-sm text-slate-500">No classes scheduled today.</p>}
          </div>
          <p className="mt-4 text-sm text-slate-500">Sessions you have marked: {data.attendance?.sessionsMarked ?? 'unavailable'}</p>
        </div>
      </div>
      <div className="card mt-4 overflow-hidden">
        <div className="px-5 py-4 font-bold text-navy">Recent complaints</div>
        <table className="data"><thead><tr><th>Student</th><th>Subject</th><th>Status</th></tr></thead>
          <tbody>{complaints.map((item) => <tr key={item.id}><td>{item.studentName}</td><td>{item.subject}</td><td>{statusBadge(item.status)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
