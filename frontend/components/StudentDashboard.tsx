'use client';

import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts';
import { Bell, BookOpen, CalendarClock, CircleAlert, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate, greeting, inr } from '@/lib/format';
import { AttendanceSummary } from '@/lib/types';
import { ErrorState, PageHeader, Spinner, StatCard, statusBadge } from './ui';

type Dashboard = {
  student: { name: string; usn: string; semester: number; section: string; cgpa: number; department: { name: string }; batch: string };
  enrolledCourses: number;
  attendance: AttendanceSummary;
};

export function StudentDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<Dashboard | null>(null);
  const [fees, setFees] = useState<{ pendingAmount: number; recentPayments: Array<{ id: string; amount: number; status: string; paidAt: string; receiptNumber: string }> } | null>(null);
  const [complaints, setComplaints] = useState<{ active: number } | null>(null);
  const [notes, setNotes] = useState<Array<{ id: string; title: string; message: string; createdAt: string; isRead: boolean }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; eventDate: string }>>([]);
  const [classes, setClasses] = useState<Array<{ id: string; courseCode: string; subjectName: string; startTime: string; endTime: string; room: string; facultyName: string; isUpcoming: boolean; isToday: boolean }>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/api/students/me/dashboard'),
      api.get('/api/fees/me/summary'),
      api.get('/api/complaints/summary'),
      api.get('/api/notifications', { params: { limit: 4 } }),
      api.get('/api/announcements/upcoming'),
      api.get('/api/timetable/me'),
    ]).then(([dashboard, feeRes, complaintRes, noteRes, eventRes, timeRes]) => {
      setData(dashboard.data);
      setFees(feeRes.data);
      setComplaints(complaintRes.data);
      setNotes(noteRes.data);
      setEvents(eventRes.data);
      setClasses((timeRes.data.entries || []).filter((entry: { isToday: boolean }) => entry.isToday));
    }).catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data || !fees || !complaints) return <Spinner label="Gathering your campus day" />;
  const attendance = data.attendance;
  const available = attendance.available !== false && typeof attendance.percentage === 'number';
  const donut = available ? [
    { name: 'Present', value: attendance.present || 0, color: '#16a34a' },
    { name: 'Late', value: attendance.late || 0, color: '#f59e0b' },
    { name: 'Absent', value: attendance.absent || 0, color: '#ef4444' },
  ] : [];

  return (
    <div>
      <PageHeader eyebrow="Student overview" title={greeting(user?.name || data.student.name)} subtitle="Here's what's happening with your campus today." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<ClipboardIcon />} label="Overall attendance" value={available ? `${attendance.percentage}%` : 'Temporarily unavailable'} hint={available ? `${attendance.present} present of ${attendance.total} classes` : attendance.message} tone={available && (attendance.percentage || 0) < 75 ? 'red' : 'green'} />
        <StatCard icon={<BookOpen size={18} />} label="Enrolled courses" value={String(data.enrolledCourses)} hint={`${data.student.department.name} · Sem ${data.student.semester}`} tone="indigo" />
        <StatCard icon={<WalletCards size={18} />} label="Pending fees" value={inr(fees.pendingAmount)} hint="Simulated campus payments" tone={fees.pendingAmount > 0 ? 'amber' : 'green'} />
        <StatCard icon={<CircleAlert size={18} />} label="Active complaints" value={String(complaints.active)} hint="Submitted or under review" tone="navy" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="flex items-center justify-between"><h2 className="font-bold text-navy">Attendance analytics</h2><p className="text-xs text-slate-500">{data.student.usn}</p></div>
          {available ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="h-64">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={donut} dataKey="value" innerRadius={58} outerRadius={84} paddingAngle={3}>
                      {donut.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <p className="text-center text-sm text-slate-500">Present counts toward the percentage. Late is tracked separately.</p>
              </div>
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={attendance.subjects || []}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="percentage" radius={[8, 8, 0, 0]} fill="#4f46e5" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : <div className="mt-6 rounded-2xl bg-amber-50 px-4 py-8 text-center text-amber-900">Attendance: Temporarily unavailable. Your profile, courses, and fees are unaffected.</div>}
          {available && <div className="mt-2 h-48">
            <ResponsiveContainer>
              <AreaChart data={attendance.monthly || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Area dataKey="percentage" stroke="#2563eb" fill="#dbeafe" />
              </AreaChart>
            </ResponsiveContainer>
          </div>}
        </div>
        <div className="space-y-4">
          <div className="card p-5">
            <div className="mb-3 flex items-center gap-2 font-bold text-navy"><CalendarClock size={16} /> Today's classes</div>
            {classes.length === 0 && <p className="text-sm text-slate-500">No classes on today's timetable.</p>}
            {classes.map((item) => (
              <div key={item.id} className="mb-3 rounded-2xl bg-slate-50 px-3 py-2">
                <p className="text-sm font-semibold">{item.startTime}–{item.endTime} · {item.courseCode}</p>
                <p className="text-xs text-slate-500">{item.subjectName} · {item.room} · {item.facultyName}</p>
              </div>
            ))}
          </div>
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between font-bold text-navy"><span className="flex items-center gap-2"><Bell size={16} /> Notifications</span><Link href="/notifications" className="text-xs text-indigo-600">View all</Link></div>
            {notes.map((note) => <div key={note.id} className="mb-3"><p className="text-sm font-semibold">{note.title}</p><p className="text-xs text-slate-500">{note.message}</p></div>)}
          </div>
          <div className="card p-5">
            <p className="mb-3 font-bold text-navy">Upcoming events</p>
            {events.map((event) => <p key={event.id} className="mb-2 text-sm"><span className="font-semibold">{formatDate(event.eventDate)}</span> · {event.title}</p>)}
            {events.length === 0 && <p className="text-sm text-slate-500">No upcoming events.</p>}
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="px-5 py-4 font-bold text-navy">Recent attendance</div>
          <table className="data">
            <thead><tr><th>Date</th><th>Subject</th><th>Status</th></tr></thead>
            <tbody>
              {(attendance.recent || []).map((row) => <tr key={row.id}><td>{formatDate(row.date)}</td><td>{row.code}</td><td>{statusBadge(row.status)}</td></tr>)}
              {!available && <tr><td colSpan={3}>Attendance history is temporarily unavailable.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card overflow-hidden">
          <div className="px-5 py-4 font-bold text-navy">Recent fee transactions</div>
          <table className="data">
            <thead><tr><th>Receipt</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              {fees.recentPayments.slice(0, 5).map((payment) => <tr key={payment.id}><td>{payment.receiptNumber}</td><td>{inr(payment.amount)}</td><td>{statusBadge(payment.status)}</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ClipboardIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 5h6M9 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" /></svg>;
}
