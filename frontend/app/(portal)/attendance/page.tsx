'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { AttendanceSummary } from '@/lib/types';
import { ErrorState, PageHeader, Progress, Spinner, statusBadge, useToast } from '@/components/ui';

export default function AttendancePage() {
  const { user } = useAuth();
  return user?.role === 'FACULTY' ? <FacultyMarker /> : <StudentAttendance />;
}

function StudentAttendance() {
  const [data, setData] = useState<AttendanceSummary | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<number | null>(null);
  useEffect(() => {
    api.get('/api/attendance/me').then((response) => setData(response.data)).catch((err) => {
      setStatus(err.response?.status || null);
      setError(errorMessage(err, 'Attendance is temporarily unavailable'));
    });
  }, []);
  if (error) {
    return (
      <div>
        <PageHeader eyebrow="Attendance" title="Attendance record" subtitle="This page calls the attendance service directly." />
        <ErrorState message={status === 503 || status === 504 ? 'Attendance: Temporarily unavailable. Login, courses, fees, and complaints still work.' : error} />
      </div>
    );
  }
  if (!data) return <Spinner />;
  return (
    <div>
      <PageHeader eyebrow="Attendance" title={`${data.percentage}% overall`} subtitle="Present classes divided by conducted classes. Late is recorded, but not counted as present." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(data.subjects || []).map((subject) => (
          <div key={subject.subjectId} className="card p-5">
            <div className="flex items-start justify-between"><div><p className="text-xs font-bold text-indigo-600">{subject.code}</p><p className="font-bold text-navy">{subject.name}</p></div><p className="text-xl font-extrabold">{subject.percentage}%</p></div>
            <div className="mt-4"><Progress value={subject.percentage} /></div>
            <p className="mt-2 text-xs text-slate-500">{subject.present} present · {subject.late} late · {subject.absent} absent</p>
            {subject.lowAttendance && <p className="mt-2 text-xs font-semibold text-red-600">Below the 75% eligibility line</p>}
          </div>
        ))}
      </div>
      <div className="card mt-4 p-5">
        <h2 className="font-bold text-navy">Monthly trend</h2>
        <div className="h-64"><ResponsiveContainer><BarChart data={data.monthly || []}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="percentage" fill="#2563eb" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </div>
      <div className="card mt-4 overflow-hidden">
        <div className="px-5 py-4 font-bold text-navy">History</div>
        <table className="data"><thead><tr><th>Date</th><th>Subject</th><th>Faculty</th><th>Status</th></tr></thead>
          <tbody>{(data.recent || []).map((row) => <tr key={row.id}><td>{formatDate(row.date)}</td><td>{row.subject}</td><td>{row.facultyName}</td><td>{statusBadge(row.status)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function FacultyMarker() {
  const toast = useToast();
  const [courses, setCourses] = useState<Array<{ id: string; code: string; name: string; section: string; subjectId: string }>>([]);
  const [courseKey, setCourseKey] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [students, setStudents] = useState<Array<{ studentId: string; studentName: string; usn: string; status: 'PRESENT' | 'ABSENT' | 'LATE' }>>([]);
  const [sessions, setSessions] = useState<Array<{ id: string; date: string; code: string; subject: string; present: number; total: number; section: string }>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/courses/me').then((response) => {
      setCourses(response.data);
      if (response.data[0]) setCourseKey(`${response.data[0].id}:${response.data[0].section}`);
    }).catch((err) => setError(errorMessage(err)));
    api.get('/api/attendance/sessions').then((response) => setSessions(response.data)).catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    const course = courses.find((item) => `${item.id}:${item.section}` === courseKey);
    if (!course) return;
    api.get(`/api/courses/${course.id}/students`, { params: { section: course.section } }).then((response) => {
      setStudents(response.data.map((student: { studentId: string; studentName: string; usn: string }) => ({ ...student, status: 'PRESENT' as const })));
    }).catch((err) => setError(errorMessage(err)));
  }, [courseKey, courses]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const course = courses.find((item) => `${item.id}:${item.section}` === courseKey);
    if (!course) return;
    try {
      await api.post('/api/attendance/sessions', {
        courseId: course.id,
        subjectId: course.subjectId,
        subjectCode: course.code,
        subjectName: course.name,
        courseCode: course.code,
        section: course.section,
        date,
        records: students.map((student) => ({ studentId: student.studentId, studentName: student.studentName, usn: student.usn, status: student.status })),
      });
      toast('Attendance saved');
      const response = await api.get('/api/attendance/sessions');
      setSessions(response.data);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (error) return <ErrorState message={error} />;
  return (
    <div>
      <PageHeader eyebrow="Faculty" title="Mark attendance" subtitle="Only faculty and administrators can change attendance records." />
      <form className="card p-5" onSubmit={save}>
        <div className="grid gap-3 md:grid-cols-2">
          <select className="field" value={courseKey} onChange={(event) => setCourseKey(event.target.value)}>
            {courses.map((course) => <option key={`${course.id}:${course.section}`} value={`${course.id}:${course.section}`}>{course.code} · {course.name} · Section {course.section}</option>)}
          </select>
          <input className="field" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100">
          <table className="data"><thead><tr><th>USN</th><th>Student</th><th>Status</th></tr></thead>
            <tbody>{students.map((student) => (
              <tr key={student.studentId}>
                <td>{student.usn}</td><td>{student.studentName}</td>
                <td>
                  <select className="field h-10" value={student.status} onChange={(event) => setStudents((current) => current.map((item) => item.studentId === student.studentId ? { ...item, status: event.target.value as 'PRESENT' | 'ABSENT' | 'LATE' } : item))}>
                    <option>PRESENT</option><option>ABSENT</option><option>LATE</option>
                  </select>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <button className="btn btn-primary mt-4" disabled={students.length === 0}>Save attendance</button>
      </form>
      <div className="card mt-4 overflow-hidden">
        <div className="px-5 py-4 font-bold text-navy">Recent sessions</div>
        <table className="data"><thead><tr><th>Date</th><th>Subject</th><th>Section</th><th>Present</th></tr></thead>
          <tbody>{sessions.slice(0, 8).map((session) => <tr key={session.id}><td>{formatDate(session.date)}</td><td>{session.code} {session.subject}</td><td>{session.section}</td><td>{session.present}/{session.total}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
