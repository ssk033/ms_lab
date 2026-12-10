'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, GraduationCap, ShieldCheck, Sparkles } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const demos = [
  { role: 'Student', email: 'student@campus360.com', who: 'Sanidhya Singh' },
  { role: 'Faculty', email: 'faculty@campus360.com', who: 'Dr. Anita Sharma' },
  { role: 'Admin', email: 'admin@campus360.com', who: 'Aditi Menon' },
];

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('student@campus360.com');
  const [password, setPassword] = useState('Campus@123');
  const [remember, setRemember] = useState(true);
  const [form, setForm] = useState({ firstName: '', lastName: '', usn: '', departmentId: 'CSE', semester: '1', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') {
        await api.post('/api/auth/login', { email, password, rememberMe: remember });
      } else {
        await api.post('/api/auth/register', { ...form, email, password, semester: Number(form.semester) });
      }
      await refresh();
      router.replace('/dashboard');
    } catch (err) {
      setError(errorMessage(err, 'Unable to sign in'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-navy text-white lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div className="absolute -left-20 top-16 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-blue-400/20 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="" className="h-12 w-12" />
            <p className="text-2xl font-extrabold tracking-tight">CAMPUS360</p>
          </div>
          <h1 className="mt-16 max-w-md text-5xl font-extrabold leading-tight">One campus. Every workflow. Complete clarity.</h1>
          <p className="mt-5 max-w-md text-blue-100">Attendance, courses, fees, complaints, and notifications — each owned by an independent service, reached through one secure gateway.</p>
        </div>
        <div className="relative grid gap-4">
          {[{ icon: GraduationCap, title: 'Student life in one view', copy: 'Attendance, timetable, fees, and complaints stay in sync with live services.' }, { icon: ShieldCheck, title: 'Gateway-enforced access', copy: 'JWT sessions are checked before any campus API is reached.' }, { icon: Sparkles, title: 'Built to keep working', copy: 'If attendance goes offline, the rest of campus stays open.' }].map((item) => (
            <div key={item.title} className="flex gap-3 rounded-2xl bg-white/10 p-4">
              <item.icon />
              <div><p className="font-semibold">{item.title}</p><p className="text-sm text-blue-100">{item.copy}</p></div>
            </div>
          ))}
        </div>
      </section>
      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-indigo-600">Welcome back</p>
          <h2 className="mt-2 text-3xl font-extrabold text-navy">{mode === 'login' ? 'Sign in to campus' : 'Create a student account'}</h2>
          <p className="mt-2 text-sm text-slate-500">Use a demo account for evaluation, or register a new student.</p>
          <form className="mt-8 space-y-4" onSubmit={onSubmit}>
            {mode === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <input className="field" placeholder="First name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} required />
                <input className="field" placeholder="Last name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} required />
                <input className="field" placeholder="USN" value={form.usn} onChange={(event) => setForm({ ...form, usn: event.target.value })} required />
                <input className="field" placeholder="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
                <select className="field" value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })}>
                  {['CSE', 'ISE', 'ECE', 'ME', 'AIML'].map((code) => <option key={code}>{code}</option>)}
                </select>
                <input className="field" type="number" min={1} max={8} value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })} />
              </div>
            )}
            <label className="block text-sm font-medium text-slate-600">Email
              <input className="field mt-1" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <label className="block text-sm font-medium text-slate-600">Password
              <input className="field mt-1" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            </label>
            {mode === 'login' && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Remember me
              </label>
            )}
            {error && <p className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={16} /></button>
          </form>
          <button className="mt-4 text-sm font-semibold text-indigo-600" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'New student? Register' : 'Already registered? Sign in'}
          </button>
          <div className="mt-8">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Demo accounts · password Campus@123</p>
            <div className="mt-3 grid gap-2">
              {demos.map((demo) => (
                <button key={demo.email} type="button" className="card flex items-center justify-between px-4 py-3 text-left hover:border-indigo-200" onClick={() => { setMode('login'); setEmail(demo.email); setPassword('Campus@123'); }}>
                  <span><span className="block text-sm font-bold text-navy">{demo.role}</span><span className="text-xs text-slate-500">{demo.who} · {demo.email}</span></span>
                  <ArrowRight size={16} className="text-indigo-500" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
