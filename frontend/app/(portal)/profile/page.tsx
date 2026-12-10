'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { ErrorState, PageHeader, Spinner, useToast } from '@/components/ui';

export default function ProfilePage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [profile, setProfile] = useState<Record<string, any> | null>(null);
  const [error, setError] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  useEffect(() => {
    if (user?.role !== 'STUDENT') {
      setProfile(user);
      setPhone(user?.phone || '');
      return;
    }
    api.get('/api/students/me').then((response) => {
      setProfile(response.data);
      setPhone(response.data.phone || '');
      setAddress(response.data.address || '');
    }).catch((err) => setError(errorMessage(err)));
  }, [user]);

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      if (user?.role === 'STUDENT') await api.patch(`/api/students/${user.id}`, { phone, address });
      else await api.patch(`/api/users/${user?.id}`, { phone });
      await refresh();
      toast('Profile updated');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (error) return <ErrorState message={error} />;
  if (!profile) return <Spinner />;
  const rows = user?.role === 'STUDENT'
    ? [
        ['Name', profile.name], ['USN', profile.usn], ['Email', profile.email], ['Department', profile.department?.name],
        ['Semester', profile.semester], ['Section', profile.section], ['Batch', profile.batch], ['CGPA', profile.cgpa],
        ['Admission year', profile.admissionYear], ['Date of birth', formatDate(profile.dateOfBirth)], ['Status', profile.status],
      ]
    : [['Name', user?.name], ['Email', user?.email], ['Role', user?.role], ['Department', user?.department], ['Designation', user?.designation], ['Cabin', user?.cabin || '—']];

  return (
    <div>
      <PageHeader eyebrow="Profile" title={user?.role === 'STUDENT' ? 'Academic profile' : 'Faculty profile'} subtitle="Identity is stored in the user service. Academic details stay in the student service." />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-2">
            {rows.map(([label, value]) => <div key={String(label)}><dt className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</dt><dd className="mt-1 font-semibold text-navy">{value || '—'}</dd></div>)}
          </dl>
          {user?.role === 'STUDENT' && (
            <div className="mt-6">
              <p className="mb-2 text-sm font-bold text-navy">Enrolled courses</p>
              <div className="grid gap-2">
                {(profile.enrollments || []).map((item: { id: string; courseCode: string; courseName: string; facultyName?: string; credits: number }) => (
                  <div key={item.id} className="rounded-2xl bg-slate-50 px-4 py-3 text-sm"><span className="font-bold">{item.courseCode}</span> {item.courseName} · {item.credits} credits · {item.facultyName}</div>
                ))}
              </div>
            </div>
          )}
        </div>
        <form className="card space-y-3 p-6" onSubmit={save}>
          <p className="font-bold text-navy">Contact</p>
          <input className="field" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Phone" />
          {user?.role === 'STUDENT' && <textarea className="field h-28 py-3" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Address" />}
          <button className="btn btn-primary w-full">Save</button>
        </form>
      </div>
    </div>
  );
}
