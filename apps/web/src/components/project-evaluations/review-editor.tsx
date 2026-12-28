'use client';

import { evaluationProblems, PROJECT_EVALUATION_LIMITS, PROJECT_REVIEW_COMMENT, scoreFields, weightedScore, type AnswerValue, type Answers, type ProjectReviewView } from '@radar/contracts';
import { Alert, Badge, Button, Card, Dialog, Field, ProgressBar, Textarea } from '@radar/ui';
import { CheckCircle2, ChevronRight, Lock, Save, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { FormRenderer } from '@/components/forms/form-renderer';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';
import { councilProjectHref } from './paths';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const n = (v: number) => toPersianDigits(String(v));

/** A council member's own review of one project (Council §3.3, P-54): criteria, summary, live score, submit once. */
export function ProjectReviewEditor({ r }: { r: ProjectReviewView }) {
  const router = useRouter();
  const form = r.form.definition;
  const editable = r.editable;
  const [answers, setAnswers] = useState<Answers>(r.answers);
  const [comment, setComment] = useState(r.comment);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string>(r.updatedAt);
  const [busy, setBusy] = useState<'save' | 'submit' | 'discard' | null>(null);
  const [dialog, setDialog] = useState<'submit' | 'discard' | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<{ message: string; stale: boolean } | null>(null);
  const version = useRef(r.updatedAt);
  const file = councilProjectHref(r.evaluationId);

  const problems = useMemo(() => evaluationProblems('council', form, answers, comment), [form, answers, comment]);
  const blockers = Object.keys(problems.fields).length + (problems.comment ? 1 : 0);
  const live = weightedScore(form, answers);
  const criteria = scoreFields(form).length;
  const submitted = r.status === 'submitted';

  const save = async (): Promise<boolean> => {
    if (!dirty) return true;
    try {
      const res = await api<{ updatedAt: string }>(`/council/projects/reviews/${r.id}`, { method: 'PUT', body: { answers, comment, expectedUpdatedAt: version.current } });
      version.current = res.updatedAt;
      setSavedAt(res.updatedAt);
      setDirty(false);
      return true;
    } catch (e) {
      const err = e as ClientApiError;
      setError({ message: err.message, stale: err.status === 409 });
      return false;
    }
  };

  const run = async (kind: 'save' | 'submit' | 'discard') => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'save') {
        await save();
        return;
      }
      if (kind === 'submit' && !(await save())) return;
      await api(`/council/projects/reviews/${r.id}/${kind}`, { method: 'POST', body: { expectedUpdatedAt: version.current } });
      if (kind === 'discard') router.push(file);
      else router.refresh();
    } catch (e) {
      const err = e as ClientApiError;
      setError({ message: err.message, stale: err.status === 409 });
    } finally {
      setBusy(null);
      setDialog(null);
    }
  };

  const change = (id: string, v: AnswerValue) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setDirty(true);
  };

  return (
    <div className="space-y-6">
      <Link href={file} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link hover:underline">
        <ChevronRight className="size-4" aria-hidden />
        پرونده‌ی «{r.title}»
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold md:text-[28px]">ارزیابی پروژه</h1>
            {submitted ? <Badge tone="success" dot>ثبت شد</Badge> : <Badge tone="primary" dot>پیش‌نویس</Badge>}
          </div>
          <p className="mt-1 text-muted">{r.title}، {r.company.name}، {r.programTitle}، فرم «{r.form.name}» نسخه‌ی {n(r.form.version)}</p>
        </div>
        {!submitted && editable ? <span className="text-[13px] text-muted" aria-live="polite">{dirty ? 'تغییرات ذخیره نشده' : `ذخیره‌شده ${day(savedAt)}`}</span> : null}
      </div>

      {submitted ? (
        <Alert tone="success" icon={<CheckCircle2 aria-hidden />} title="ارزیابی شما ثبت شد">
          {r.submittedAt ? `${day(r.submittedAt)}. ` : ''}ارزیابی ثبت‌شده تغییر نمی‌کند. نتیجه از میانگین امتیاز همه‌ی اعضا حساب می‌شود.
        </Alert>
      ) : !editable ? (
        <Alert tone="info" icon={<Lock aria-hidden />} title="فقط خواندنی">این ارزیابی بسته شده است و پیش‌نویس شما دیگر پذیرفته نمی‌شود.</Alert>
      ) : null}
      {error ? (
        <Alert tone="danger" title="انجام نشد" action={error.stale ? <Button size="sm" variant="secondary" onClick={() => location.reload()}>بارگذاری دوباره</Button> : undefined}>
          {error.message}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="min-w-0 p-5 md:p-6">
          <FormRenderer definition={form} answers={answers} onChange={change} errors={showErrors ? problems.fields : {}} disabled={!editable} idPrefix="pr" />
          <div className="mt-8 border-t border-border pt-6">
            <Field id="pr-comment" label={PROJECT_REVIEW_COMMENT.label} hint={PROJECT_REVIEW_COMMENT.hint} error={showErrors && problems.comment ? problems.comment : undefined} required>
              {editable ? (
                <Textarea
                  id="pr-comment"
                  rows={6}
                  maxLength={PROJECT_EVALUATION_LIMITS.commentMax}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    setDirty(true);
                  }}
                  aria-invalid={showErrors && !!problems.comment}
                />
              ) : (
                <p id="pr-comment" className="whitespace-pre-line break-words rounded-control border border-border bg-surface-2 px-3.5 py-3 leading-7 text-text">{comment || '—'}</p>
              )}
            </Field>
          </div>
          {editable ? (
            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="ghost" className="text-danger" onClick={() => setDialog('discard')} disabled={!!busy}>
                <Trash2 className="size-4" aria-hidden />
                کنار گذاشتن پیش‌نویس
              </Button>
              <div className="flex flex-col gap-2 sm:items-end">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="secondary" onClick={() => run('save')} loading={busy === 'save'} disabled={!dirty || !!busy}>
                    <Save className="size-4" aria-hidden />
                    ذخیره‌ی پیش‌نویس
                  </Button>
                  <Button variant="accent"
                    onClick={() => {
                      setShowErrors(true);
                      if (!blockers) setDialog('submit');
                    }}
                    disabled={!!busy}
                  >
                    <Send className="size-4" aria-hidden />
                    ثبت نهایی ارزیابی
                  </Button>
                </div>
                {showErrors && blockers ? <span className="text-[13px] text-danger">{n(blockers)} مورد هنوز کامل نیست.</span> : null}
              </div>
            </div>
          ) : null}
        </Card>

        <div className="min-w-0">
          <Card className="p-5 lg:sticky lg:top-24">
            <h2 className="text-lg font-semibold">امتیاز شما</h2>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-[34px] font-bold leading-none tabular text-text-strong">
                {(submitted ? r.score : live.score) === null ? '—' : ((submitted ? r.score : live.score) as number).toLocaleString('fa-IR', { maximumFractionDigits: 2 })}
              </span>
              <span className="text-muted">از {n(form.scoring.max)}</span>
            </div>
            <p className="mt-1 text-[13px] text-muted">میانگین وزنی معیارها روی مقیاس {n(form.scoring.min)} تا {n(form.scoring.max)}.</p>
            {!submitted ? <ProgressBar className="mt-4" value={criteria ? Math.round((live.answered / criteria) * 100) : 0} label={`معیارهای امتیازدار: ${n(live.answered)} از ${n(criteria)}`} /> : null}
            <p className="mt-4 border-t border-border pt-4 text-[13px] leading-6 text-muted">اعضای دیگر امتیاز شما را تا حساب شدن نتیجه نمی‌بینند. نتیجه از میانگین همه‌ی اعضا حساب می‌شود و شرکت آن را نمی‌بیند.</p>
          </Card>
        </div>
      </div>

      <Dialog
        open={dialog === 'submit'}
        onClose={() => !busy && setDialog(null)}
        title="ارزیابی ثبت شود؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={!!busy}>هنوز نه</Button>
            <Button variant="accent" onClick={() => run('submit')} loading={busy === 'submit'}>ثبت نهایی</Button>
          </>
        }
      >
        بعد از ثبت، پاسخ‌ها و امتیاز ({live.score === null ? '—' : live.score.toLocaleString('fa-IR', { maximumFractionDigits: 2 })}) ثابت می‌ماند و دیگر تغییر نمی‌کند.
      </Dialog>
      <Dialog
        open={dialog === 'discard'}
        onClose={() => !busy && setDialog(null)}
        title="پیش‌نویس کنار گذاشته شود؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={!!busy}>انصراف</Button>
            <Button variant="destructive" onClick={() => run('discard')} loading={busy === 'discard'}>کنار گذاشتن</Button>
          </>
        }
      >
        پاسخ‌های این پیش‌نویس پاک می‌شود. بعداً می‌توانید ارزیابی را از نو شروع کنید.
      </Dialog>
    </div>
  );
}
