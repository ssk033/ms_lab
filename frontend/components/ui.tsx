'use client';

import { createContext, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import clsx from 'clsx';

type Toast = { id: number; message: string; tone: 'success' | 'error' };
const ToastContext = createContext<(message: string, tone?: 'success' | 'error') => void>(() => undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  function push(message: string, tone: 'success' | 'error' = 'success') {
    const id = Date.now();
    setToasts((current) => [...current, { id, message, tone }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 3200);
  }
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[80] flex w-[min(92vw,360px)] flex-col gap-2">
        {toasts.map((toast) => (
          <div key={toast.id} className={clsx('rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-card', toast.tone === 'success' ? 'bg-navy' : 'bg-red-600')}>
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-[240px] place-items-center text-slate-500">
      <div className="flex items-center gap-2"><Loader2 className="animate-spin" size={18} /> {label}</div>
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="card grid place-items-center px-6 py-14 text-center">
      <div>
        <p className="text-lg font-semibold text-navy">{title}</p>
        <p className="mt-1 max-w-md text-sm text-slate-500">{body}</p>
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card flex items-start gap-3 border-red-100 bg-red-50 px-5 py-4 text-red-800">
      <AlertTriangle className="mt-0.5 shrink-0" size={18} />
      <div>
        <p className="font-semibold">This section is unavailable</p>
        <p className="text-sm">{message}</p>
        {onRetry && <button className="btn btn-ghost mt-3 h-9" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-navy md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = 'indigo' }: { label: string; value: string; hint?: string; icon: React.ReactNode; tone?: 'indigo' | 'green' | 'amber' | 'red' | 'navy' }) {
  const tones = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    navy: 'bg-blue-50 text-blue-700',
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className={clsx('grid h-10 w-10 place-items-center rounded-2xl', tones[tone])}>{icon}</div>
      </div>
      <p className="mt-3 text-2xl font-extrabold tracking-tight text-navy">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/40 p-4" onClick={onClose}>
      <div className="card max-h-[90vh] w-full max-w-lg overflow-auto p-6" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">{title}</h2>
          <button className="grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100" onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function statusBadge(status: string) {
  const key = status.toUpperCase();
  const tone = key === 'PRESENT' || key === 'SUCCESS' || key === 'PAID' || key === 'RESOLVED' || key === 'UP' || key === 'ACTIVE'
    ? 'badge-success'
    : key === 'LATE' || key === 'PARTIAL' || key === 'UNDER_REVIEW' || key === 'PENDING' || key === 'DEGRADED'
      ? 'badge-warning'
      : key === 'ABSENT' || key === 'FAILED' || key === 'REJECTED' || key === 'DOWN'
        ? 'badge-danger'
        : 'badge-info';
  return <span className={clsx('badge', tone)}>{key.replaceAll('_', ' ')}</span>;
}

export function Progress({ value }: { value: number }) {
  const tone = value < 75 ? 'bg-red-500' : value < 85 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
      <div className={clsx('h-full rounded-full', tone)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function SuccessNote({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><CheckCircle2 size={16} /> {children}</div>;
}
