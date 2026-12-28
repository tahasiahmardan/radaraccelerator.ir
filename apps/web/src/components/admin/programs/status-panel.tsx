'use client';

import { PROGRAM_STATUS_LABELS, PROGRAM_TRANSITION_LABELS, PROGRAM_TRANSITIONS, type AdminProgramDetail, type ProgramStatus } from '@radar/contracts';
import { Alert, Button, Card, Dialog } from '@radar/ui';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';

const CONFIRM: Record<string, string> = {
  'draft>upcoming': 'برنامه در صفحه‌ی برنامه‌های سایت دیده می‌شود و ثبت‌نام در بازه‌ی تعیین‌شده باز است.',
  'upcoming>ongoing': 'برنامه «در حال اجرا» نشان داده می‌شود. ثبت‌نام‌های تازه طبق بازه‌ی ثبت‌نام بسته می‌ماند.',
  'upcoming>draft': 'برنامه از سایت برداشته می‌شود و فقط در پنل می‌ماند. اطلاعاتش پاک نمی‌شود.',
  'ongoing>completed': 'برنامه پایان‌یافته نشان داده می‌شود. همه‌ی سوابق، ارزیابی‌ها و ارتباط‌ها می‌ماند.',
  'completed>archived': 'برنامه از سایت برداشته و فقط‌خواندنی می‌شود. سوابق دست نمی‌خورد و هر وقت بخواهید از بایگانی خارج می‌شود.',
  'archived>completed': 'برنامه دوباره قابل ویرایش و در سایت با وضعیت پایان‌یافته دیده می‌شود.',
};

const DANGER = new Set(['completed>archived', 'upcoming>draft']);

/** Lifecycle of a program (Admin spec §4.3 A, H), one confirmed step at a time. */
export function StatusPanel({ program: p, canManage }: { program: AdminProgramDetail; canManage: boolean }) {
  const router = useRouter();
  const [target, setTarget] = useState<ProgramStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = p.readiness.filter((r) => r.blocking && !r.ok);
  const blocked = (to: ProgramStatus) => (to === 'upcoming' ? missing.length > 0 : to === 'ongoing' ? missing.some((m) => m.key !== 'applyOpen') : false);
  const key = (to: ProgramStatus) => `${p.status}>${to}` as keyof typeof PROGRAM_TRANSITION_LABELS;

  async function apply() {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/programs/${p.id}/status`, { method: 'PUT', body: { status: target, expectedUpdatedAt: p.updatedAt } });
      setTarget(null);
      router.refresh();
    } catch (e) {
      setError((e as ClientApiError).message);
      setTarget(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5 md:p-6">
      <h2 className="text-lg font-semibold">وضعیت برنامه</h2>
      <p className="mt-1 text-[15px]">
        اکنون: <span className="font-semibold text-text-strong">{PROGRAM_STATUS_LABELS[p.status]}</span>
      </p>
      {canManage ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {PROGRAM_TRANSITIONS[p.status].map((to, i) => (
            <Button key={to} variant={i === 0 && !DANGER.has(key(to)) ? (p.status === 'draft' ? 'primary' : 'accent') : 'secondary'} disabled={blocked(to)} onClick={() => setTarget(to)}>
              {PROGRAM_TRANSITION_LABELS[key(to)]}
            </Button>
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-control bg-surface-2 px-4 py-3 text-sm text-muted">برای تغییر وضعیت برنامه مجوز «مدیریت برنامه‌ها» لازم است.</p>
      )}
      {canManage && PROGRAM_TRANSITIONS[p.status].some(blocked) ? <p className="mt-3 text-[13px] leading-6 text-muted">برای انتشار، موارد لازم در بخش «آمادگی» را کامل کنید.</p> : null}
      {error ? <Alert tone="danger" className="mt-4" title={error} /> : null}
      <Dialog
        open={!!target}
        onClose={() => setTarget(null)}
        title={target ? `${PROGRAM_TRANSITION_LABELS[key(target)]}: ${p.title}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setTarget(null)}>انصراف</Button>
            <Button variant={target && DANGER.has(key(target)) ? 'destructive' : 'accent'} loading={busy} onClick={apply}>
              {target ? PROGRAM_TRANSITION_LABELS[key(target)] : ''}
            </Button>
          </>
        }
      >
        {target ? CONFIRM[key(target)] : null}
      </Dialog>
    </Card>
  );
}
