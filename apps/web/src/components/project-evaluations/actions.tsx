'use client';

import { PROJECT_EVALUATION_LIMITS } from '@radar/contracts';
import { Alert, Button, Dialog, Field, Textarea } from '@radar/ui';
import { Ban, ClipboardPen, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { councilReviewHref } from './paths';

/** A council member opens (or continues) their own review. */
export function StartReviewButton({ evaluationId, continuing }: { evaluationId: string; continuing: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <Button
        className="w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const { id } = await api<{ id: string }>(`/council/projects/${evaluationId}/review`, { method: 'POST' });
            router.push(councilReviewHref(id));
          } catch (e) {
            setBusy(false);
            setError((e as ClientApiError).message);
          }
        }}
      >
        <ClipboardPen className="size-4" aria-hidden />
        {continuing ? 'ادامه‌ی ارزیابی من' : 'شروع ارزیابی'}
      </Button>
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}

/**
 * Cancel an open request (coach or admin, before any review is submitted) or close it with the reviews so far
 * (admin, when a member cannot take part). Both need a reason and are kept in the audit log.
 */
export function EvaluationAction({ kind, endpoint, updatedAt }: { kind: 'cancel' | 'close'; endpoint: string; updatedAt: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = reason.trim().length < PROJECT_EVALUATION_LIMITS.reasonMin;
  const cancel = kind === 'cancel';
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`${endpoint}/${kind}`, { method: 'POST', body: { reason: reason.trim(), expectedUpdatedAt: updatedAt } });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant={cancel ? 'ghost' : 'accent'} className={cancel ? 'w-full text-danger' : 'w-full'} onClick={() => setOpen(true)}>
        {cancel ? <Ban className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
        {cancel ? 'لغو درخواست' : 'بستن با ارزیابی‌های ثبت‌شده'}
      </Button>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={cancel ? 'درخواست ارزیابی لغو شود؟' : 'ارزیابی با همین ارزیابی‌ها بسته شود؟'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
            <Button variant={cancel ? 'destructive' : 'accent'} onClick={run} loading={busy} disabled={short}>{cancel ? 'لغو درخواست' : 'بستن و حساب نتیجه'}</Button>
          </>
        }
      >
        <p className="leading-7">
          {cancel
            ? 'درخواست از صف شورا بیرون می‌رود و در سابقه با دلیل لغو می‌ماند. اگر نقطه‌ی عطف دوباره آماده شد، می‌توانید دوباره درخواست بدهید.'
            : 'نتیجه از میانگین ارزیابی‌های ثبت‌شده حساب می‌شود و پیش‌نویس اعضای دیگر دیگر پذیرفته نمی‌شود. این کار برگشت ندارد.'}
        </p>
        <Field id={`ev-${kind}-reason`} label={cancel ? 'دلیل لغو' : 'دلیل بستن'} required className="mt-4">
          <Textarea id={`ev-${kind}-reason`} rows={3} maxLength={PROJECT_EVALUATION_LIMITS.reasonMax} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error ? <Alert tone="danger" className="mt-3" title="انجام نشد">{error}</Alert> : null}
      </Dialog>
    </>
  );
}
