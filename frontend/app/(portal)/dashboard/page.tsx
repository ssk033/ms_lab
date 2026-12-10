'use client';

import { AdminDashboard } from '@/components/AdminDashboard';
import { FacultyDashboard } from '@/components/FacultyDashboard';
import { StudentDashboard } from '@/components/StudentDashboard';
import { useAuth } from '@/lib/auth';

export default function DashboardPage() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN') return <AdminDashboard />;
  if (user?.role === 'FACULTY') return <FacultyDashboard />;
  return <StudentDashboard />;
}
