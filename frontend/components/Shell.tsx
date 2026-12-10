'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell, BookOpen, CalendarDays, CircleDollarSign, ClipboardList, GraduationCap, LayoutDashboard,
  LogOut, Menu, Megaphone, Search, ShieldCheck, UserRound, Users, WalletCards, X, Activity,
} from 'lucide-react';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { initials } from '@/lib/format';
import { Role } from '@/lib/types';

const items: Array<{ href: string; label: string; icon: typeof LayoutDashboard; roles: Role[] }> = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard, roles: ['ADMIN', 'FACULTY', 'STUDENT'] },
  { href: '/profile', label: 'My Profile', icon: UserRound, roles: ['FACULTY', 'STUDENT'] },
  { href: '/attendance', label: 'Attendance', icon: ClipboardList, roles: ['FACULTY', 'STUDENT'] },
  { href: '/courses', label: 'Courses', icon: BookOpen, roles: ['FACULTY', 'STUDENT'] },
  { href: '/timetable', label: 'Timetable', icon: CalendarDays, roles: ['ADMIN', 'FACULTY', 'STUDENT'] },
  { href: '/fees', label: 'Fees & Payments', icon: WalletCards, roles: ['STUDENT'] },
  { href: '/complaints', label: 'Complaints', icon: CircleDollarSign, roles: ['FACULTY', 'STUDENT'] },
  { href: '/notifications', label: 'Notifications', icon: Bell, roles: ['ADMIN', 'FACULTY', 'STUDENT'] },
  { href: '/admin/students', label: 'Students', icon: GraduationCap, roles: ['ADMIN'] },
  { href: '/admin/faculty', label: 'Faculty', icon: Users, roles: ['ADMIN'] },
  { href: '/admin/courses', label: 'Course studio', icon: BookOpen, roles: ['ADMIN'] },
  { href: '/admin/fees', label: 'Fee desk', icon: WalletCards, roles: ['ADMIN'] },
  { href: '/admin/complaints', label: 'Complaint desk', icon: CircleDollarSign, roles: ['ADMIN'] },
  { href: '/admin/announcements', label: 'Announcements', icon: Megaphone, roles: ['ADMIN'] },
  { href: '/admin/activity', label: 'Activity', icon: Activity, roles: ['ADMIN'] },
  { href: '/admin/health', label: 'System health', icon: ShieldCheck, roles: ['ADMIN'] },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ students: Array<{ id: string; name: string; usn?: string }>; courses: Array<{ id: string; code: string; name: string }>; faculty: Array<{ id: string; name: string }> } | null>(null);
  const visible = items.filter((item) => user && item.roles.includes(user.role));

  useEffect(() => {
    if (!user) return;
    api.get('/api/notifications/unread-count').then((response) => setUnread(response.data.unread || 0)).catch(() => setUnread(0));
  }, [user, pathname]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return;
    }
    const handle = setTimeout(() => {
      api.get('/api/search', { params: { q: query.trim() } }).then((response) => setResults(response.data)).catch(() => setResults(null));
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  async function logout() {
    await api.post('/api/auth/logout');
    router.replace('/login');
  }

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <aside className={clsx('fixed inset-y-0 left-0 z-40 w-[268px] bg-navy text-white transition-transform lg:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex h-20 items-center gap-3 px-6">
          <img src="/logo.svg" alt="" className="h-10 w-10" />
          <div>
            <p className="text-lg font-extrabold tracking-tight">CAMPUS360</p>
            <p className="text-[11px] uppercase tracking-[0.16em] text-blue-200">Smart campus</p>
          </div>
        </div>
        <nav className="space-y-1 px-3">
          {visible.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={clsx('flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium', active ? 'bg-white text-navy' : 'text-blue-100 hover:bg-white/10')}>
                <Icon size={18} /> {item.label}
              </Link>
            );
          })}
        </nav>
        <button onClick={logout} className="absolute bottom-5 left-3 right-3 flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-blue-100 hover:bg-white/10">
          <LogOut size={18} /> Sign out
        </button>
      </aside>
      {open && <button className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="lg:pl-[268px]">
        <header className="sticky top-0 z-20 flex h-20 items-center gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur md:px-8">
          <button className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 lg:hidden" onClick={() => setOpen(true)}><Menu size={18} /></button>
          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="absolute left-3 top-3 text-slate-400" size={16} />
            <input className="field pl-9" placeholder="Search students, courses, faculty" value={query} onChange={(event) => setQuery(event.target.value)} />
            {results && (
              <div className="card absolute mt-2 w-full p-2">
                {results.students.slice(0, 4).map((student) => <Link key={student.id} href="/admin/students" className="block rounded-xl px-3 py-2 text-sm hover:bg-slate-50" onClick={() => setQuery('')}>{student.name} · {student.usn}</Link>)}
                {results.courses.slice(0, 4).map((course) => <Link key={course.id} href={user?.role === 'ADMIN' ? '/admin/courses' : '/courses'} className="block rounded-xl px-3 py-2 text-sm hover:bg-slate-50" onClick={() => setQuery('')}>{course.code} · {course.name}</Link>)}
                {results.faculty.slice(0, 3).map((person) => <p key={person.id} className="px-3 py-2 text-sm text-slate-600">{person.name}</p>)}
                {results.students.length + results.courses.length + results.faculty.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No matches</p>}
              </div>
            )}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/notifications" className="relative grid h-10 w-10 place-items-center rounded-2xl border border-slate-200">
              <Bell size={18} />
              {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-600 text-sm font-bold text-white">{initials(user?.name || 'C')}</div>
              <div className="hidden sm:block">
                <p className="text-sm font-bold text-navy">{user?.name}</p>
                <p className="text-xs text-slate-500">{user?.role}</p>
              </div>
            </div>
            <button className="hidden text-slate-400 md:grid" onClick={() => setOpen(false)}><X className="hidden" size={1} /></button>
          </div>
        </header>
        <main className="px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
