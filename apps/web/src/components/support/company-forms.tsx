'use client';

import { SUPPORT_LIMITS, type CompanyTicketView, type FileMeta, type TicketCategoryView } from '@radar/contracts';
import { Alert, Button, Card, cn, Field, Input, Textarea } from '@radar/ui';
import { CheckCircle2, RotateCcw, Send, Star } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AttachmentPicker } from '@/components/tasks/bits';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';
import { companyTicketHref } from './paths';

const n = (v: number) => toPersianDigits(String(v));

/** Company › new ticket: category (cards), subject, description, attachments. */
export function NewTicketForm({ categories }: { categories: TicketCategoryView[] }) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const t = await api<{ id: string }>('/workspace/company/support', { method: 'POST', body: { categoryId, subject, body, fileIds: files.map((f) => f.id) } });
      router.push(companyTicketHref(t.id));
    } catch (err) {
      const x = err as ClientApiError;
      setError(x.message);
      setFields(x.fields ?? {});
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {error ? <Alert tone="danger" title="تیکت ثبت نشد">{error}</Alert> : null}
      <Card className="space-y-5 p-5 md:p-6">
        <fieldset>
          <legend className="text-sm font-medium text-text-strong">موضوع درخواست شما درباره‌ی چیست؟ <span className="text-danger">*</span></legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {categories.map((c) => (
              <label
                key={c.id}
                className={cn(
                  'flex min-h-[44px] cursor-pointer flex-col gap-1 rounded-[12px] border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus',
                  categoryId === c.id ? 'border-primary bg-primary-soft' : 'border-border hover:border-border-strong',
                )}
              >
                <span className="flex items-center gap-2 font-medium text-text-strong">
                  <input type="radio" name="category" value={c.id} checked={categoryId === c.id} onChange={() => setCategoryId(c.id)} aria-label={c.name} aria-describedby={c.description ? `cat-${c.id}` : undefined} className="size-4 accent-[var(--color-primary)]" />
                  {c.name}
                </span>
                {c.description ? <span id={`cat-${c.id}`} className="ps-6 text-[13.5px] leading-6 text-muted">{c.description}</span> : null}
              </label>
            ))}
          </div>
          {fields.categoryId ? <p className="mt-2 text-sm text-danger">{fields.categoryId}</p> : null}
        </fieldset>
        <Field id="t-subject" label="موضوع" required error={fields.subject} hint="یک جمله‌ی کوتاه؛ مثلاً «فاکتور سفارش دوره صادر نشد».">
          <Input id="t-subject" value={subject} maxLength={SUPPORT_LIMITS.subjectMax} onChange={(e) => setSubject(e.target.value)} aria-invalid={!!fields.subject || undefined} />
        </Field>
        <Field id="t-body" label="شرح" required error={fields.body} hint="چه اتفاقی افتاد، در کدام صفحه، و چه انتظاری داشتید. شماره‌ی سفارش یا تصویر صفحه کمک می‌کند.">
          <Textarea id="t-body" rows={7} value={body} maxLength={SUPPORT_LIMITS.bodyMax} onChange={(e) => setBody(e.target.value)} aria-invalid={!!fields.body || undefined} />
        </Field>
        <AttachmentPicker id="t-files" files={files} setFiles={setFiles} uploadUrl="/workspace/company/support/files" fileHref={() => null} max={SUPPORT_LIMITS.filesMax} />
      </Card>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">همه‌ی اعضای شرکت تیکت و پاسخ‌ها را می‌بینند.</p>
        <Button variant="accent" type="submit" loading={busy} disabled={!categoryId || subject.trim().length < SUPPORT_LIMITS.subjectMin || body.trim().length < 10}>
          <Send className="size-4" aria-hidden /> ثبت تیکت
        </Button>
      </div>
    </form>
  );
}

/** Company › one ticket: reply box, close, reopen and the satisfaction rating. */
export function CompanyTicketActions({ t }: { t: CompanyTicketView }) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  async function run(key: string, path: string, payload: unknown) {
    setBusy(key);
    setError(null);
    setFieldError(undefined);
    try {
      await api(`/workspace/company/support/${t.id}${path}`, { method: 'POST', body: payload });
      setBody('');
      setFiles([]);
      router.refresh();
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.message);
      setFieldError(x.fields?.body);
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="space-y-6">
      {error ? <Alert tone="danger" title="انجام نشد">{error}</Alert> : null}
      {t.canReply ? (
        <Card className="space-y-4 p-5 md:p-6">
          <h2 className="text-lg font-semibold">پاسخ شما</h2>
          <Field id="r-body" label="پیام" required error={fieldError}>
            <Textarea id="r-body" rows={5} value={body} maxLength={SUPPORT_LIMITS.bodyMax} onChange={(e) => setBody(e.target.value)} aria-invalid={!!fieldError || undefined} />
          </Field>
          <AttachmentPicker id="r-files" files={files} setFiles={setFiles} uploadUrl="/workspace/company/support/files" fileHref={() => null} max={SUPPORT_LIMITS.filesMax} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {t.canClose ? (
              <Button variant="ghost" onClick={() => run('close', '/close', { version: t.version })} loading={busy === 'close'} disabled={!!busy}>
                <CheckCircle2 className="size-4" aria-hidden /> مشکل حل شد، تیکت را ببند
              </Button>
            ) : <span />}
            <Button variant="accent" onClick={() => run('reply', '/messages', { body, fileIds: files.map((f) => f.id) })} loading={busy === 'reply'} disabled={!!busy || body.trim().length < SUPPORT_LIMITS.bodyMin}>
              <Send className="size-4" aria-hidden /> ارسال پاسخ
            </Button>
          </div>
        </Card>
      ) : null}
      {t.canRate ? <RateCard t={t} busy={busy} run={run} /> : null}
      {t.canReopen ? (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-medium text-text-strong">مشکل هنوز باقی است؟</div>
            <p className="text-sm text-muted">تا ۱۴ روز بعد از بستن می‌توانید همین تیکت را دوباره باز کنید.</p>
          </div>
          <Button variant="secondary" onClick={() => run('reopen', '/reopen', { version: t.version })} loading={busy === 'reopen'} disabled={!!busy}>
            <RotateCcw className="size-4" aria-hidden /> بازکردن دوباره
          </Button>
        </Card>
      ) : null}
    </div>
  );
}

function RateCard({ t, busy, run }: { t: CompanyTicketView; busy: string | null; run: (k: string, p: string, b: unknown) => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const labels = ['', 'خیلی ضعیف', 'ضعیف', 'متوسط', 'خوب', 'عالی'];
  return (
    <Card className="space-y-4 p-5 md:p-6">
      <div>
        <h2 className="text-lg font-semibold">از پاسخ پشتیبانی راضی بودید؟</h2>
        <p className="text-sm text-muted">امتیاز شما فقط یک بار ثبت می‌شود و به بهتر شدن پشتیبانی کمک می‌کند.</p>
      </div>
      <fieldset>
        <legend className="sr-only">امتیاز از ۱ تا ۵</legend>
        <div className="flex flex-wrap items-center gap-1">
          {[1, 2, 3, 4, 5].map((v) => (
            <label key={v} className="grid size-11 cursor-pointer place-items-center rounded-control has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus" title={labels[v]}>
              <input type="radio" name="rating" value={v} checked={rating === v} onChange={() => setRating(v)} className="sr-only" aria-label={`${n(v)} از ۵ · ${labels[v]}`} />
              <Star className={cn('size-7', v <= rating ? 'fill-accent text-accent' : 'text-border-strong')} aria-hidden />
            </label>
          ))}
          <span className="ms-2 text-sm text-muted" aria-live="polite">{rating ? `${n(rating)} از ۵ · ${labels[rating]}` : 'امتیاز را انتخاب کنید'}</span>
        </div>
      </fieldset>
      <Field id="rate-comment" label="نظر شما" hint="اختیاری">
        <Textarea id="rate-comment" rows={3} value={comment} maxLength={SUPPORT_LIMITS.ratingCommentMax} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button variant="accent" onClick={() => run('rate', '/rating', { rating, comment })} loading={busy === 'rate'} disabled={!!busy || !rating}>ثبت امتیاز</Button>
      </div>
    </Card>
  );
}
