'use client';

import { GRADUATION_LIMITS, type AdminEnrollmentDetail } from '@radar/contracts';
import { Alert, Button, Dialog, Field, Textarea } from '@radar/ui';
import { GraduationCap, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDateTime } from '@/lib/format';

/** Graduation of one enrollment (6.5a, P-53): the record once graduated, or the confirmation for a participant. */
export function GraduationPanel({ enrollment: e, canManage }: { enrollment: AdminEnrollmentDetail; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const g = e.graduation;

  async function confirm() {
    setBusy(true);
    setErrors({});
    setError('');
    try {
      await api(`/admin/companies/enrollments/${e.id}/graduate`, { method: 'POST', body: { summary, internalNote: note, expectedUpdatedAt: e.updatedAt } });
      setOpen(false);
      router.refresh();
    } catch (x) {
      const err = x as ClientApiError;
      setErrors(err.fields ?? {});
      setError(err.fields ? '' : err.message);
    } finally {
      setBusy(false);
    }
  }

  if (g) {
    return (
      <section aria-label="فارغ‌التحصیلی" className="space-y-3">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold"><GraduationCap className="size-5 text-muted" aria-hidden /> فارغ‌التحصیلی</h3>
        <p className="text-[13px] text-muted">{formatJalaliDateTime(new Date(g.at))}{g.by ? `، تأیید: ${g.by}` : ''}</p>
        <div>
          <div className="text-[13px] font-medium text-muted">جمع‌بندی پایانی (شرکت می‌بیند)</div>
          <p className="mt-1 whitespace-pre-line text-sm leading-7">{g.summary}</p>
        </div>
        {g.internalNote ? (
          <div className="rounded-control bg-surface-2 p-3">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted"><Lock className="size-3.5" aria-hidden /> یادداشت داخلی</div>
            <p className="mt-1 whitespace-pre-line text-sm leading-7">{g.internalNote}</p>
          </div>
        ) : null}
      </section>
    );
  }
  if (!e.canGraduate || !canManage) return null;
  return (
    <section aria-label="فارغ‌التحصیلی" className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold">فارغ‌التحصیلی</h3>
        <p className="mt-1 max-w-xl text-sm leading-7 text-muted">وقتی شرکت برنامه را تمام کرد، فارغ‌التحصیلی را تأیید کنید. سوابق می‌ماند و بخش‌های فعال برای شرکت فقط‌خواندنی می‌شوند.</p>
      </div>
      <Button variant="secondary" onClick={() => { setSummary(''); setNote(''); setErrors({}); setError(''); setOpen(true); }}><GraduationCap aria-hidden /> ثبت فارغ‌التحصیلی</Button>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="تأیید فارغ‌التحصیلی"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
            <Button variant="accent" onClick={() => void confirm()} disabled={busy} aria-busy={busy}>تأیید فارغ‌التحصیلی</Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-muted">«{e.programTitle}»: این کار برگشت ندارد و در مسیر برنامه‌ی شرکت ثبت می‌شود.</p>
        {error ? <Alert tone="danger" title={error} className="mt-3" /> : null}
        <Field id="grad-summary" label="جمع‌بندی پایانی" required error={errors.summary} hint="شرکت این متن را در «عملکرد و سوابق» می‌بیند." className="mt-3">
          <Textarea id="grad-summary" rows={5} value={summary} maxLength={GRADUATION_LIMITS.summaryMax} onChange={(x) => setSummary(x.target.value)} />
        </Field>
        <Field id="grad-note" label="یادداشت داخلی" optional error={errors.internalNote} hint="فقط مدیران می‌بینند." className="mt-3">
          <Textarea id="grad-note" rows={3} value={note} maxLength={GRADUATION_LIMITS.noteMax} onChange={(x) => setNote(x.target.value)} />
        </Field>
      </Dialog>
    </section>
  );
}
