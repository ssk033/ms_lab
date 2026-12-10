'use client';

import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { ErrorState, PageHeader, Spinner } from '@/components/ui';

export default function CoursesPage() {
  const [courses, setCourses] = useState<Array<Record<string, any>>>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    api.get('/api/courses/me').then((response) => setCourses(response.data)).catch((err) => setError(errorMessage(err))).finally(() => setLoaded(true));
  }, []);
  const visible = useMemo(() => courses.filter((course) => `${course.code} ${course.name} ${course.facultyName || ''}`.toLowerCase().includes(query.toLowerCase())), [courses, query]);
  if (error) return <ErrorState message={error} />;
  if (!loaded) return <Spinner />;
  return (
    <div>
      <PageHeader eyebrow="Academics" title="Courses" subtitle="Enrolled or assigned courses from the course service." action={<input className="field w-56" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />} />
      {visible.length === 0 ? <p className="text-sm text-slate-500">No courses match that search.</p> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((course) => (
            <article key={`${course.id}-${course.section}`} className="card p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{course.code}</p>
              <h2 className="mt-1 text-lg font-bold text-navy">{course.name}</h2>
              <p className="mt-2 text-sm text-slate-500">{course.description}</p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-slate-400">Faculty</dt><dd className="font-semibold">{course.facultyName || 'Assigned faculty'}</dd></div>
                <div><dt className="text-slate-400">Credits</dt><dd className="font-semibold">{course.credits}</dd></div>
                <div><dt className="text-slate-400">Semester</dt><dd className="font-semibold">{course.semester}</dd></div>
                <div><dt className="text-slate-400">Section</dt><dd className="font-semibold">{course.section || '—'}</dd></div>
              </dl>
              {course.schedule && <p className="mt-3 text-xs text-slate-500">{course.schedule.join(' · ')}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
