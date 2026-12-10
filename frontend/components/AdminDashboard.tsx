'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, BookOpen, CircleAlert, GraduationCap, IndianRupee, Users } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { greeting, inr } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { ErrorState, PageHeader, Spinner, StatCard } from './ui';

const colors = ['#172554', '#4f46e5', '#2563eb', '#0ea5e9', '#14b8a6'];

export function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [health, setHealth] = useState<{ attendanceAvailable: boolean; services: Array<{ key: string; name: string; status: string }> } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/api/admin/overview'), api.get('/api/admin/health')])
      .then(([overview, healthRes]) => { setData(overview.data); setHealth(healthRes.data); })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!data) return <Spinner label="Loading campus statistics" />;
  const students = data.students;
  const fees = data.fees;
  const attendanceDown = health ? !health.attendanceAvailable : Boolean(data.errors?.attendance);

  return (
    <div>
      <PageHeader eyebrow="Administration" title={greeting(user?.name || 'Registrar')} subtitle="Campus-wide academic and finance snapshot from live services." action={<Link className="btn btn-navy" href="/admin/health">System health</Link>} />
      {attendanceDown && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
          <AlertTriangle size={18} className="mt-0.5" />
          <p className="text-sm"><strong>Attendance service is unavailable.</strong> Student profiles, courses, fees, complaints, and sign-in continue to work. Attendance figures will show as temporarily unavailable until the service is restored.</p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={<GraduationCap size={18} />} label="Total students" value={students ? String(students.total) : '—'} tone="indigo" />
        <StatCard icon={<Users size={18} />} label="Total faculty" value={data.users ? String(data.users.FACULTY) : '—'} tone="navy" />
        <StatCard icon={<BookOpen size={18} />} label="Total courses" value={data.courses ? String(data.courses.totalCourses) : '—'} tone="green" />
        <StatCard icon={<IndianRupee size={18} />} label="Fees collected" value={fees ? inr(fees.collected) : '—'} tone="green" />
        <StatCard icon={<IndianRupee size={18} />} label="Pending payments" value={fees ? inr(fees.pending) : '—'} tone="amber" />
        <StatCard icon={<CircleAlert size={18} />} label="Active complaints" value={data.complaints ? String(data.complaints.active) : '—'} tone="red" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-bold text-navy">Department distribution</h2>
          <div className="h-72">
            {students ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={students.byDepartment} dataKey="count" nameKey="code" innerRadius={60} outerRadius={90}>
                    {students.byDepartment.map((_: unknown, index: number) => <Cell key={index} fill={colors[index % colors.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : <p className="pt-10 text-sm text-amber-700">Student service is unavailable.</p>}
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold text-navy">Monthly fee collection</h2>
          <div className="h-72">
            {fees ? (
              <ResponsiveContainer>
                <BarChart data={fees.monthly}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="amount" fill="#172554" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <p className="pt-10 text-sm text-amber-700">Fee service is unavailable.</p>}
          </div>
        </div>
      </div>
      <div className="card mt-4 p-5">
        <h2 className="font-bold text-navy">Attendance statistics</h2>
        {data.attendance ? (
          <div className="mt-4 h-64">
            <p className="mb-2 text-sm text-slate-500">Average attendance across tracked students: {data.attendance.averagePercentage}%</p>
            <ResponsiveContainer>
              <BarChart data={data.attendance.bySubject}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="code" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="percentage" fill="#4f46e5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-6 text-sm text-amber-900">Attendance statistics are temporarily unavailable.</p>}
      </div>
    </div>
  );
}
