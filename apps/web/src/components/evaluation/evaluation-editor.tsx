'use client';

import { evaluationProblems, scoreFields, weightedScore, type AnswerValue, type Answers, type EvaluationDetail } from '@radar/contracts';
import { Alert, Badge, Button, Card, Dialog, Field, ProgressBar, Textarea, cn } from '@radar/ui';
import { CheckCircle2, ChevronRight, CircleCheck, Cloud, CloudOff, Lock, Send, Trash2, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnswerList } from '@/components/company/application';
import { FormRenderer } from '@/components/forms/form-renderer';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';
import { scoreText } from '@/components/coach/bits';

/** Where one workspace keeps its evaluation routes (coach: §3.3 B, mentor/evaluator: §3.4, P-39). */
export interface EvaluationRoutes {
  /** API base of the evaluation itself: `${api}/${id}`, `/submit`, `/discard`. */
  api: string;
  back: { href: string; label: string };
  /** Where to go after the draft is discarded. */
  afterDiscard: string;
  /** Base of links to earlier stages' evaluations (`${earlierBase}/${id}`), where the workspace may open them. */
  earlierBase?: string;
  /** Download base for the application's files. */
  fileBase: string;
}

const AUTOSAVE_MS = 1200;
const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });
const n = (v: number) => toPersianDigits(String(v));
type SaveState = { kind: 'idle' } | { kind: 'dirty' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error'; message: string } | { kind: 'stale' };

/** The evaluator's editor for one admission stage (Coach spec §3.3 B, P-38): criteria, comment, live score, submit. */
export function EvaluationEditor({ d, routes }: { d: EvaluationDetail; routes: EvaluationRoutes }) {
  const router = useRouter();
  const form = d.form.definition;
  const editable = d.editable;
  const [answers, setAnswers] = useState<Answers>(d.answers);
  const [comment, setComment] = useState(d.comment);
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const [dialog, setDialog] = useState<'submit' | 'discard' | null>(null);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const version = useRef(d.updatedAt);
  const latest = useRef({ answers: d.answers, comment: d.comment });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<boolean> | null>(null);
  const pending = useRef(false);

  const problems = useMemo(() => evaluationProblems(d.stage, form, answers, comment), [d.stage, form, answers, comment]);
  const blockers = Object.keys(problems.fields).length + (problems.comment ? 1 : 0);
  const live = weightedScore(form, answers);
  const criteria = scoreFields(form).length;

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (inflight.current) {
      pending.current = true;
      await inflight.current;
    }
    if (!pending.current) return true;
    pending.current = false;
    setSave({ kind: 'saving' });
    const run = (async () => {
      try {
        const res = await api<{ updatedAt: string }>(`${routes.api}/${d.id}`, { method: 'PUT', body: { ...latest.current, expectedUpdatedAt: version.current } });
        version.current = res.updatedAt;
        setSave(pending.current ? { kind: 'dirty' } : { kind: 'saved', at: new Date() });
        return true;
      } catch (e) {
        const err = e as ClientApiError;
        pending.current = true;
        setSave(err.status === 409 ? { kind: 'stale' } : { kind: 'error', message: err.message });
        return false;
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = run;
    const ok = await run;
    return ok && (pending.current ? flush() : true);
  }, [d.id]);

  const schedule = () => {
    pending.current = true;
    setSave((s) => (s.kind === 'stale' ? s : { kind: 'dirty' }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
  };
  const change = (id: string, value: AnswerValue) => {
    if (!editable) return;
    const next = { ...latest.current.answers, [id]: value };
    latest.current = { ...latest.current, answers: next };
    setAnswers(next);
    schedule();
  };
  const changeComment = (v: string) => {
    if (!editable) return;
    latest.current = { ...latest.current, comment: v };
    setComment(v);
    schedule();
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || inflight.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const askSubmit = () => {
    setShowErrors(true);
    setActionError(null);
    if (blockers) {
      const first = document.querySelector('[aria-invalid="true"]');
      if (first instanceof HTMLElement) first.focus();
      return;
    }
    setDialog('submit');
  };

  const submit = async () => {
    setBusy(true);
    setActionError(null);
    if (!(await flush())) {
      setBusy(false);
      setDialog(null);
      return;
    }
    try {
      await api(`${routes.api}/${d.id}/submit`, { method: 'POST', body: { expectedUpdatedAt: version.current } });
      router.refresh();
      setDialog(null);
      setBusy(false);
    } catch (e) {
      setBusy(false);
      setDialog(null);
      setActionError((e as ClientApiError).message);
    }
  };

  const discard = async () => {
    setBusy(true);
    setActionError(null);
    try {
      if (timer.current) clearTimeout(timer.current);
      pending.current = false;
      await inflight.current;
      await api(`${routes.api}/${d.id}/discard`, { method: 'POST', body: { expectedUpdatedAt: version.current } });
      router.push(routes.afterDiscard);
    } catch (e) {
      setBusy(false);
      setDialog(null);
      setActionError((e as ClientApiError).message);
    }
  };

  const submitted = d.status === 'submitted';
  const council = d.stage === 'council';
  const doneTitle = council ? 'ارزیابی شما ثبت شد' : d.passed === false ? 'زیر حد نصاب؛ پرونده منتظر تصمیم مدیر است' : d.score === null ? 'یافته‌ها ثبت شد' : 'ارزیابی ثبت شد و متقاضی به مرحله‌ی بعد رفت';
  const doneNote = council
    ? 'ارزیابی ثبت‌شده تغییر نمی‌کند. نتیجه از میانگین امتیاز همه‌ی اعضا حساب می‌شود و در پرونده‌ی متقاضی دیده می‌شود.'
    : 'ارزیابی ثبت‌شده تغییر نمی‌کند و شرکت امتیاز و متن آن را نمی‌بیند.';
  return (
    <div className="space-y-6">
      <Link href={routes.back.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link hover:underline">
        <ChevronRight className="size-4" aria-hidden />
        {routes.back.label}
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold md:text-[28px]">{d.stageLabel}</h1>
            {submitted ? <Badge tone="success" dot>ثبت شد</Badge> : <Badge tone="primary" dot>پیش‌نویس</Badge>}
          </div>
          <p className="mt-1 text-muted">{d.company.name} · {d.programTitle} · فرم «{d.form.name}» نسخه‌ی {n(d.form.version)}</p>
        </div>
        {!submitted ? <SaveStatus save={save} editable={editable} updatedAt={d.updatedAt} /> : null}
      </div>

      {submitted ? (
        <Alert tone={d.passed === false ? 'warning' : 'success'} icon={d.passed === false ? <TriangleAlert aria-hidden /> : <CheckCircle2 aria-hidden />} title={doneTitle}>
          {[d.evaluator?.fullName, d.submittedAt ? day(d.submittedAt) : null].filter(Boolean).join(' · ')}. {doneNote}
        </Alert>
      ) : !editable ? (
        <Alert tone="info" icon={<Lock aria-hidden />} title="فقط خواندنی">{council ? 'ارزیابی شورا برای این متقاضی بسته است.' : 'این شرکت دیگر در مرحله‌ی پذیرش نیست.'}</Alert>
      ) : null}
      {actionError ? <Alert tone="danger" title="انجام نشد">{actionError}</Alert> : null}
      {save.kind === 'stale' ? (
        <Alert tone="danger" title="ذخیره نشد" action={<Button size="sm" variant="secondary" onClick={() => location.reload()}>بارگذاری دوباره</Button>}>این ارزیابی در صفحه‌ی دیگری تغییر کرده است. صفحه را دوباره باز کنید.</Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 md:p-6">
            <FormRenderer definition={form} answers={answers} onChange={change} errors={showErrors ? problems.fields : {}} disabled={!editable} idPrefix="ev" />
            <div className="mt-8 border-t border-border pt-6">
              <Field id="ev-comment" label={d.commentLabel.label} hint={d.commentLabel.hint} error={showErrors && problems.comment ? problems.comment : undefined} required>
                {editable ? (
                  <Textarea id="ev-comment" rows={6} maxLength={4000} value={comment} onChange={(e) => changeComment(e.target.value)} aria-invalid={showErrors && !!problems.comment} />
                ) : (
                  <p id="ev-comment" className="whitespace-pre-line break-words rounded-control border border-border bg-surface-2 px-3.5 py-3 leading-7 text-text">{comment || '—'}</p>
                )}
              </Field>
            </div>
            {editable ? (
              <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <Button variant="ghost" className="text-danger" onClick={() => setDialog('discard')}>
                  <Trash2 className="size-4" aria-hidden />
                  کنار گذاشتن پیش‌نویس
                </Button>
                <div className="flex flex-col gap-2 sm:items-end">
                  <Button variant="accent" onClick={askSubmit}>
                    <Send className="size-4" aria-hidden />
                    ثبت نهایی ارزیابی
                  </Button>
                  {showErrors && blockers ? <span className="text-[13px] text-danger">{n(blockers)} مورد هنوز کامل نیست.</span> : null}
                </div>
              </div>
            ) : null}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card className="p-5 lg:sticky lg:top-24">
            <h2 className="text-lg font-semibold">{d.stage === 'psychological' ? 'وضعیت' : 'امتیاز'}</h2>
            {d.stage === 'psychological' ? (
              <p className="mt-2 text-[14.5px] leading-7 text-muted">ارزیابی روان‌شناختی امتیاز ندارد و در نتیجه‌ی پذیرش اثر مستقیم ندارد.</p>
            ) : (
              <>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className={cn('text-[34px] font-bold leading-none tabular', submitted && d.passed === false ? 'text-warning' : 'text-text-strong')}>
                    {(submitted ? d.score : live.score) === null ? '—' : ((submitted ? d.score : live.score) as number).toLocaleString('fa-IR', { maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-muted">از {n(form.scoring.max)}</span>
                </div>
                <p className="mt-1 text-[13px] text-muted">میانگین وزنی معیارها روی مقیاس {n(form.scoring.min)} تا {n(form.scoring.max)}.</p>
                {!submitted ? (
                  <ProgressBar className="mt-4" value={criteria ? Math.round((live.answered / criteria) * 100) : 0} label={`معیارهای امتیازدار: ${n(live.answered)} از ${n(criteria)}`} />
                ) : null}
                {council ? (
                  <>
                    <dl className="mt-4 space-y-2 border-t border-border pt-4 text-[14.5px]">
                      <div className="flex items-center justify-between">
                        <dt className="text-muted">پذیرفته از</dt>
                        <dd className="font-medium text-text-strong tabular">{d.thresholds?.accept == null ? 'تعیین نشده' : toPersianDigits(String(d.thresholds.accept))}</dd>
                      </div>
                      <div className="flex items-center justify-between">
                        <dt className="text-muted">پذیرش مشروط از</dt>
                        <dd className="font-medium text-text-strong tabular">{d.thresholds?.conditional == null ? 'ندارد' : toPersianDigits(String(d.thresholds.conditional))}</dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-[13px] leading-6 text-muted">نتیجه از میانگین امتیاز همه‌ی اعضای شورا حساب می‌شود، نه از امتیاز یک نفر.</p>
                  </>
                ) : (
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-[14.5px]">
                    <span className="text-muted">حد نصاب این مرحله</span>
                    <span className="font-medium text-text-strong tabular">{d.passScore === null ? 'ندارد' : toPersianDigits(String(d.passScore))}</span>
                  </div>
                )}
                {!council && !submitted && d.passScore !== null && live.score !== null ? (
                  <p className={cn('mt-2 text-[13px]', live.score >= d.passScore ? 'text-success' : 'text-warning')}>
                    {live.score >= d.passScore ? 'با امتیاز فعلی، متقاضی به مرحله‌ی بعد می‌رود.' : 'با امتیاز فعلی، پرونده زیر حد نصاب می‌ماند و منتظر تصمیم مدیر می‌شود.'}
                  </p>
                ) : null}
              </>
            )}
          </Card>

          {d.earlier.length ? (
            <Card>
              <h2 className="border-b border-border px-5 py-4 text-lg font-semibold">مراحل قبلی</h2>
              <ul className="divide-y divide-border">
                {d.earlier.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      {routes.earlierBase ? (
                        <Link href={`${routes.earlierBase}/${e.id}`} className="font-medium text-text-strong hover:underline">{STAGE_NAME[e.stage]}</Link>
                      ) : (
                        <span className="font-medium text-text-strong">{STAGE_NAME[e.stage]}</span>
                      )}
                      <div className="text-[13px] text-muted">{[e.evaluator?.fullName, e.submittedAt ? day(e.submittedAt) : null].filter(Boolean).join(' · ')}</div>
                    </div>
                    <span className="shrink-0 font-semibold tabular text-text-strong">{e.score === null ? 'بدون امتیاز' : scoreText(e.score, e.scale)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {d.application.form ? (
            <AnswerList form={d.application.form.definition} answers={d.application.answers} files={d.application.files} fileBase={routes.fileBase} title="درخواست متقاضی" note={`نسخه‌ی ${n(d.application.form.version)} فرم «${d.application.form.name}»`} />
          ) : null}
        </div>
      </div>

      <Dialog
        open={dialog === 'submit'}
        onClose={() => !busy && setDialog(null)}
        title="ارزیابی ثبت شود؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>هنوز نه</Button>
            <Button variant="accent" onClick={submit} loading={busy}>ثبت نهایی</Button>
          </>
        }
      >
        بعد از ثبت، پاسخ‌ها و امتیاز {d.stage === 'psychological' ? '' : `(${live.score === null ? '—' : live.score.toLocaleString('fa-IR')}) `}ثابت می‌ماند و دیگر تغییر نمی‌کند.
        {council
          ? ' اعضای دیگر شورا امتیاز شما را تا حساب شدن نتیجه نمی‌بینند.'
          : d.passScore !== null && live.score !== null && live.score < d.passScore
            ? ' امتیاز زیر حد نصاب است؛ پرونده برای تصمیم به مدیر می‌رود.'
            : ' متقاضی به مرحله‌ی بعد می‌رود.'}
      </Dialog>
      <Dialog
        open={dialog === 'discard'}
        onClose={() => !busy && setDialog(null)}
        title="پیش‌نویس کنار گذاشته شود؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)} disabled={busy}>انصراف</Button>
            <Button variant="destructive" onClick={discard} loading={busy}>کنار گذاشتن</Button>
          </>
        }
      >
        {council ? 'پاسخ‌های این پیش‌نویس پاک می‌شود؛ هر وقت خواستید می‌توانید دوباره شروع کنید.' : 'پاسخ‌های این پیش‌نویس پاک می‌شود و همکاران دیگر می‌توانند ارزیابی این مرحله را شروع کنند.'}
      </Dialog>
    </div>
  );
}

const STAGE_NAME: Record<EvaluationDetail['stage'], string> = {
  cv_review: 'بررسی رزومه',
  initial_interview: 'مصاحبه‌ی اولیه',
  language: 'ارزیابی زبان',
  business_knowledge: 'ارزیابی دانش کسب‌وکار',
  psychological: 'ارزیابی روان‌شناختی',
  council: 'مصاحبه‌ی شورای راهبردی',
};

function SaveStatus({ save, editable, updatedAt }: { save: SaveState; editable: boolean; updatedAt: string }) {
  let icon: ReactNode = <Cloud className="size-4" aria-hidden />;
  let text: string;
  let tone = 'text-muted';
  if (!editable) {
    icon = <Lock className="size-4" aria-hidden />;
    text = 'فقط خواندنی';
  } else if (save.kind === 'saving') text = 'در حال ذخیره…';
  else if (save.kind === 'dirty') text = 'تغییرات ذخیره نشده‌اند';
  else if (save.kind === 'saved') {
    icon = <CircleCheck className="size-4" aria-hidden />;
    tone = 'text-success';
    text = `ذخیره شد، ساعت ${formatJalaliDate(save.at, { timeStyle: 'short' })}`;
  } else if (save.kind === 'error' || save.kind === 'stale') {
    icon = <CloudOff className="size-4" aria-hidden />;
    tone = 'text-danger';
    text = 'ذخیره نشد';
  } else text = `پیش‌نویس خودکار ذخیره می‌شود · ${day(updatedAt)}`;
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center gap-1.5 text-sm', tone)}>
      {icon}
      <span>{text}</span>
    </div>
  );
}
