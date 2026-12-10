'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);
  if (loading || !user) return <div className="grid min-h-screen place-items-center"><Spinner label="Checking your session" /></div>;
  return <Shell>{children}</Shell>;
}
