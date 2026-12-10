'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { Modal, PageHeader, Spinner, useToast } from '@/components/ui';

export default function AdminCoursesPage() {
  const toast = useToast();
  const [courses, setCourses] = useState<any[]>([]);
  const [faculty, setFaculty] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', credits: 3, semester: 5, department: 'CSE', description: '', facultyId: '', facultyName: '', section: 'A' });
  const [enroll, setEnroll] = useState({ studentId: '', courseId: '' });

  function load() {
    return Promise.all([
      api.get('/api/courses'),
      api.get('/api/faculty', { params: { role: 'FACULTY' } }),
      api.get('/api/students'),
    ]).then(([courseRes, facultyRes, studentRes]) => {
      setCourses(courseRes.data);
      setFaculty(facultyRes.data.users || []);
      setStudents(studentRes.data);
    });
  }
  useEffect(() => { load().catch((err) => toast(errorMessage(err), 'error')); }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    const selected = faculty.find((person) => person.id === form.facultyId);
    try {
      await api.post('/api/courses', { ...form, facultyName: selected?.name });
      toast('Course created');
      setOpen(false);
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  async function assign(courseId: string, facultyId: string, section: string) {
    const selected = faculty.find((person) => person.id === facultyId);
    if (!selected) return;
    try {
      await api.post(`/api/courses/${courseId}/assignments`, { facultyId, facultyName: selected.name, section });
      toast('Faculty assigned');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  async function enrollStudent(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post('/api/admin/enrollments', enroll);
      toast('Student enrolled');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Academics" title="Course studio" subtitle="Create courses, assign faculty, and enroll students without a shared database." action={<button className="btn btn-primary" onClick={() => setOpen(true)}>New course</button>} />
      {!courses.length ? <Spinner /> : <div className="space-y-3">{courses.map((course) => (
        <div key={course.id} className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-bold text-navy">{course.code} · {course.name}</p><p className="text-sm text-slate-500">{course.department} · Sem {course.semester} · {course.credits} credits</p></div>
            <div className="flex gap-2">
              <select className="field h-10 w-48" defaultValue="" onChange={(event) => event.target.value && assign(course.id, event.target.value, 'A')}>
                <option value="">Assign faculty</option>
                {faculty.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">{(course.assignments || []).map((item: any) => `${item.facultyName} (${item.section})`).join(' · ') || 'No faculty assigned yet'}</p>
        </div>
      ))}</div>}
      <form className="card mt-4 grid gap-3 p-5 md:grid-cols-3" onSubmit={enrollStudent}>
        <select className="field" value={enroll.studentId} onChange={(event) => setEnroll({ ...enroll, studentId: event.target.value })} required><option value="">Student</option>{students.map((student) => <option key={student.id} value={student.id}>{student.usn} · {student.name}</option>)}</select>
        <select className="field" value={enroll.courseId} onChange={(event) => setEnroll({ ...enroll, courseId: event.target.value })} required><option value="">Course</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.code}</option>)}</select>
        <button className="btn btn-navy">Enroll</button>
      </form>
      {open && <Modal title="New course" onClose={() => setOpen(false)}><form className="grid gap-3" onSubmit={create}>
        <input className="field" placeholder="Code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} required />
        <input className="field" placeholder="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        <textarea className="field h-24 py-3" placeholder="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        <div className="grid grid-cols-3 gap-2">
          <input className="field" type="number" value={form.credits} onChange={(event) => setForm({ ...form, credits: Number(event.target.value) })} />
          <input className="field" type="number" value={form.semester} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) })} />
          <input className="field" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} />
        </div>
        <select className="field" value={form.facultyId} onChange={(event) => setForm({ ...form, facultyId: event.target.value })}><option value="">Faculty</option>{faculty.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
        <button className="btn btn-primary">Save course</button>
      </form></Modal>}
    </div>
  );
}
