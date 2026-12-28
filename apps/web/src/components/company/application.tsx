'use client';

import {
  APPLICATION_STATUS_LABELS,
  applicationProgress,
  EXPORT_STATUS_LABELS,
  isEmptyAnswer,
  LEGAL_KIND_LABELS,
  MEMBER_ROLE_LABELS,
  submitBlockers,
  type AnswerValue,
  type Answers,
  type ApplicationDetail,
  type ApplicationPage,
  type FormDefinition,
  type FileMeta,
  type FormField,
} from '@radar/contracts';
import { Alert, Badge, Button, buttonVariants, Card, Dialog, ProgressBar, StatePanel, cn } from '@radar/ui';
import { ArrowLeft, ArrowRight, CalendarRange, Check, CircleAlert, CircleCheck, ClipboardList, Cloud, CloudOff, FileText, History, Lock, Pencil, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FormRenderer, type FileSupport } from '@/components/forms/form-renderer';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { formatBytes, formatJalaliDate, formatJalaliDateTime, formatNumber, formatSince, toPersianDigits } from '@/lib/format';
import { DecisionCard } from './decision';
import { InfoRequests } from './info-requests';
import { StageSteps } from './stage-steps';
import { COMPANY_BASE } from './bits';

const n = (v: number) => toPersianDigits(String(v));
const day = (iso: string) => formatJalaliDate(new Date(iso.length === 10 ? `${iso}T00:00:00+03:30` : iso), { dateStyle: 'long' });
const AUTOSAVE_MS = 1200;
const fileHref = (id: string) => `/api/workspace/company/files/${id}`;

/** Company workspace › Admission application (§13.2 C): choose a program, fill in step by step, review and submit. */
export function ApplicationScreen({ page }: { page: ApplicationPage }) {
  const c = page.current;
  if (c?.status === 'draft') return <DraftEditor key={c.id} detail={c} page={page} />;
  return (
    <div className="space-y-6">
      {c?.status === 'submitted' ? <Submitted detail={c} /> : page.canApply ? <ChooseProgram page={page} /> : <NoApplication page={page} />}
      {c?.status === 'submitted' && c.decision?.outcome === 'rejected' && page.canApply ? <ChooseProgram page={page} /> : null}
      <Past page={page} />
    </div>
  );
}

// ── choose a program ──────────────────────────────────────────────────────────

function ChooseProgram({ page }: { page: ApplicationPage }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = async (programId: string) => {
    setBusy(programId);
    setError(null);
    try {
      await api('/workspace/company/application', { method: 'POST', body: { programId } });
      router.refresh();
    } catch (e) {
      setError((e as ClientApiError).message);
      setBusy(null);
    }
  };
  const ready = page.completion.percent === 100;
  const nextProgram = page.openPrograms.find((p) => p.formReady && !p.applied);
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="min-w-0 space-y-4">
        {!ready ? (
          <Alert tone="warning" icon={<CircleAlert aria-hidden />} title={`پروفایل شرکت ${toPersianDigits(String(page.completion.percent))}٪ کامل است`} action={<Link href={COMPANY_BASE} className="text-sm font-medium text-link hover:underline">تکمیل پروفایل</Link>}>
            می‌توانید فرم را از همین حالا پر کنید؛ برای ارسال، پروفایل باید کامل باشد.
          </Alert>
        ) : null}
        {error ? <Alert tone="danger" title={error} /> : null}
        <Card className="min-w-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">برنامه‌های در حال ثبت‌نام</h2>
            <p className="mt-0.5 text-sm text-muted">برای هر برنامه فرم درخواست جداگانه‌ای پر می‌شود.</p>
          </div>
          {page.openPrograms.length ? (
            <ul className="divide-y divide-border">
              {page.openPrograms.map((p) => {
                const blocked = !p.formReady ? 'فرم درخواست این برنامه هنوز منتشر نشده است.' : p.applied ? 'برای این برنامه پیش‌تر درخواست داده‌اید.' : null;
                return (
                  <li key={p.id} className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-primary-soft text-link"><CalendarRange className="size-5" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/programs/${p.slug}`} className="font-semibold text-text-strong hover:underline">{p.title}</Link>
                      <div className="mt-0.5 text-sm text-muted">{p.applyUntil ? `مهلت درخواست: ${day(p.applyUntil)}` : 'مهلت درخواست اعلام می‌شود'}</div>
                      {blocked ? <div className="mt-1 text-sm text-muted">{blocked}</div> : null}
                    </div>
                    <Button variant={p.id === nextProgram?.id ? 'accent' : 'primary'} className="w-full sm:w-auto" disabled={!!blocked || !!busy} loading={busy === p.id} onClick={() => void start(p.id)}>
                      شروع درخواست
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <StatePanel icon={<CalendarRange aria-hidden />} title="الان برنامه‌ای در حال ثبت‌نام نیست" description="زمان ثبت‌نام دوره‌ی بعد در صفحه‌ی برنامه‌ها اعلام می‌شود. پروفایل شرکت را کامل نگه دارید تا آماده باشید." action={<Link href="/programs" className="text-sm font-medium text-link hover:underline">صفحه‌ی برنامه‌ها</Link>} />
          )}
        </Card>
      </div>
      <aside className="min-w-0">
        <Card className="p-5">
          <h2 className="text-lg font-semibold">درخواست چطور فرستاده می‌شود</h2>
          <ol className="mt-4 space-y-4">
            {[
              ['برنامه را انتخاب کنید', 'فرم همان برنامه باز می‌شود.'],
              ['فرم را بخش‌به‌بخش پر کنید', 'پاسخ‌ها خودکار ذخیره می‌شود و هم‌تیمی‌ها هم می‌توانند ادامه دهند.'],
              ['بازبینی و ارسال', 'پس از ارسال، پاسخ‌ها و پروفایل همان لحظه ثبت می‌شود و دیگر تغییر نمی‌کند.'],
            ].map(([t, s], i) => (
              <li key={t} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border-strong text-xs font-semibold text-muted">{n(i + 1)}</span>
                <div>
                  <div className="font-medium text-text-strong">{t}</div>
                  <div className="text-sm leading-6 text-muted">{s}</div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </aside>
    </div>
  );
}

function NoApplication({ page }: { page: ApplicationPage }) {
  const text =
    page.position === 'participant'
      ? 'شرکت شما در حال گذراندن برنامه است؛ درخواست تازه در این مرحله لازم نیست.'
      : page.position === 'graduated'
        ? 'شرکت شما از برنامه فارغ‌التحصیل شده است. سوابق درخواست‌های قبلی پایین همین صفحه است.'
        : 'درخواست این شرکت پیش از راه‌اندازی این بخش ثبت شده است؛ وضعیت پذیرش را در داشبورد ببینید.';
  return (
    <Card>
      <StatePanel tone="locked" icon={<Lock aria-hidden />} title="درخواست تازه‌ای در کار نیست" description={text} action={<Link href="/workspace/dashboard" className="text-sm font-medium text-link hover:underline">رفتن به داشبورد</Link>} />
    </Card>
  );
}

function Past({ page }: { page: ApplicationPage }) {
  if (!page.past.length) return null;
  return (
    <Card>
      <div className="border-b border-border px-5 py-4"><h2 className="text-lg font-semibold">درخواست‌های قبلی</h2></div>
      <ul className="divide-y divide-border">
        {page.past.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
            <FileText className="size-5 text-muted" aria-hidden />
            <span className="min-w-0 flex-1 font-medium text-text-strong">{p.programTitle}</span>
            <span className="text-sm text-muted">{p.submittedAt ? day(p.submittedAt) : '—'}</span>
            <Badge tone={p.status === 'submitted' ? 'success' : 'neutral'} dot>{APPLICATION_STATUS_LABELS[p.status]}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ── draft ─────────────────────────────────────────────────────────────────────

type SaveState = { kind: 'idle' } | { kind: 'dirty' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error'; message: string } | { kind: 'stale' };

function DraftEditor({ detail, page }: { detail: ApplicationDetail; page: ApplicationPage }) {
  const router = useRouter();
  const form = detail.form?.definition ?? null;
  const editable = page.canApply && detail.program.applicationOpen && !!form;
  const [answers, setAnswers] = useState<Answers>(detail.answers);
  const [fileMeta, setFileMeta] = useState<Record<string, FileMeta>>(detail.files);
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<'submit' | 'discard' | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const version = useRef(detail.updatedAt);
  const latest = useRef(answers);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<boolean> | null>(null);
  const pending = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  const sections = form?.sections ?? [];
  const review = sections.length;
  const progress = useMemo(() => (form ? applicationProgress(form, answers) : null), [form, answers]);
  const blockers = submitBlockers({ completion: page.completion, detail: { ...detail, answers } });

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
        const res = await api<ApplicationDetail>(`/workspace/company/application/${detail.id}`, { method: 'PUT', body: { answers: latest.current, expectedUpdatedAt: version.current } });
        version.current = res.updatedAt;
        setSave(pending.current ? { kind: 'dirty' } : { kind: 'saved', at: new Date() });
        return true;
      } catch (e) {
        const err = e as ClientApiError;
        pending.current = true;
        setSave(err.status === 409 && /تغییر کرده/.test(err.message) ? { kind: 'stale' } : { kind: 'error', message: err.message });
        return false;
      } finally {
        inflight.current = null;
      }
    })();
    inflight.current = run;
    const ok = await run;
    return ok && (pending.current ? flush() : true);
  }, [detail.id]);

  const change = (id: string, value: AnswerValue) => {
    if (!editable) return;
    const next = { ...latest.current, [id]: value };
    latest.current = next;
    setAnswers(next);
    pending.current = true;
    setSave((s) => (s.kind === 'stale' ? s : { kind: 'dirty' }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_MS);
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || inflight.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const go = (to: number) => {
    if (sections[step]) setTouched((t) => new Set(t).add(sections[step]!.id));
    setStep(to);
    void flush();
    // Back to the top of the form when the new step starts above the fold.
    if (topRef.current && topRef.current.getBoundingClientRect().top < 0) topRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      await api(`/workspace/company/application/${detail.id}/submit`, { method: 'POST', body: { expectedUpdatedAt: version.current } });
      router.refresh();
    } catch (e) {
      const err = e as ClientApiError;
      setBusy(false);
      setDialog(null);
      setActionError(err.message);
      if (err.fields) {
        setTouched(new Set(sections.map((s) => s.id)));
        const first = sections.findIndex((s) => s.fields.some((f) => err.fields?.[f.id]));
        if (first >= 0) setStep(first);
      }
    }
  };

  const discard = async () => {
    setBusy(true);
    setActionError(null);
    try {
      if (timer.current) clearTimeout(timer.current);
      pending.current = false;
      await inflight.current;
      await api(`/workspace/company/application/${detail.id}/discard`, { method: 'POST', body: { expectedUpdatedAt: version.current } });
      router.refresh();
    } catch (e) {
      setBusy(false);
      setDialog(null);
      setActionError((e as ClientApiError).message);
    }
  };

  const files: FileSupport = {
    meta: fileMeta,
    href: fileHref,
    upload: editable
      ? async (fieldId, file) => {
          const meta = await apiUpload<FileMeta>(`/workspace/company/application/${detail.id}/files?field=${encodeURIComponent(fieldId)}&name=${encodeURIComponent(file.name)}`, file);
          setFileMeta((m) => ({ ...m, [meta.id]: meta }));
          return meta;
        }
      : undefined,
  };

  const startAt = sections.slice(0, step).reduce((a, s) => a + s.fields.length, 0);
  const shownErrors = progress && sections[step] && touched.has(sections[step]!.id) ? progress.errors : {};

  return (
    <div className="space-y-6" ref={topRef}>
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{detail.program.title}</h2>
            <Badge tone="neutral" dot>{APPLICATION_STATUS_LABELS.draft}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {detail.program.applyUntil ? `مهلت ارسال: ${day(detail.program.applyUntil)}` : 'مهلت ارسال اعلام می‌شود'}
            {detail.form ? ` · ${detail.form.name}` : ''}
          </p>
        </div>
        <SaveStatus save={save} detail={detail} editable={editable} />
      </Card>

      {!detail.program.applicationOpen ? (
        <Alert tone="warning" icon={<Lock aria-hidden />} title="مهلت ثبت درخواست این برنامه تمام شده است">پیش‌نویس برای مراجعه نگه داشته شده، اما دیگر تغییر یا ارسال نمی‌شود.</Alert>
      ) : !form ? (
        <Alert tone="warning" icon={<CircleAlert aria-hidden />} title="فرم درخواست این برنامه در دسترس نیست">کارشناسان رادار در حال آماده کردن فرم هستند. پاسخ‌های ذخیره‌شده‌ی شما حفظ می‌شود.</Alert>
      ) : null}
      {save.kind === 'stale' ? (
        <Alert tone="danger" title="هم‌زمان کس دیگری این درخواست را تغییر داده است" action={<Button size="sm" variant="secondary" onClick={() => window.location.reload()}>بارگذاری دوباره</Button>}>
          برای این‌که پاسخ هیچ‌کس گم نشود، صفحه را دوباره باز کنید و تغییر آخر را تکرار کنید.
        </Alert>
      ) : null}
      {actionError ? <Alert tone="danger" title={actionError} /> : null}

      {form ? (
        <>
          <StepNav sections={sections} step={step} progress={progress} touched={touched} onGo={go} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-6">
              {step < review ? (
                <Card className="p-5 md:p-7">
                  <FormRenderer
                    definition={{ scoring: form.scoring, sections: [sections[step]!] }}
                    answers={answers}
                    onChange={change}
                    errors={shownErrors}
                    disabled={!editable}
                    idPrefix="app"
                    startAt={startAt}
                    files={files}
                  />
                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
                    {step > 0 ? (
                      <Button variant="ghost" onClick={() => go(step - 1)}><ArrowRight className="size-4" aria-hidden /> قبلی</Button>
                    ) : <span />}
                    <Button variant="accent" onClick={() => go(step + 1)}>
                      {step + 1 === review ? 'بازبینی و ارسال' : `بعدی: ${sections[step + 1]!.title}`}
                      <ArrowLeft className="size-4" aria-hidden />
                    </Button>
                  </div>
                </Card>
              ) : (
                <Review detail={detail} form={form} answers={answers} files={fileMeta} page={page} blockers={blockers} editable={editable} onEdit={(i) => go(i)} onSubmit={() => setDialog('submit')} />
              )}
            </div>
            <aside className="min-w-0 space-y-4 xl:sticky xl:top-24 xl:self-start">
              <Card className="p-5">
                <ProgressBar label="پرسش‌های لازم" value={progress?.percent ?? 0} />
                <ul className="mt-4 space-y-1">
                  {progress?.sections.map((s, i) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => go(i)} className={cn('flex min-h-11 w-full items-center gap-3 rounded-control px-2 text-start text-[14.5px] hover:bg-surface-2/60', step === i && 'bg-surface-2/70')}>
                        <Dot done={s.done} warn={touched.has(s.id) && s.invalid > 0} />
                        <span className="min-w-0 flex-1 truncate text-text-strong">{s.title}</span>
                        <span className="tabular text-xs text-muted">{`${n(s.answered)}/${n(s.required)}`}</span>
                      </button>
                    </li>
                  ))}
                  <li>
                    <Link href={COMPANY_BASE} className="flex min-h-11 items-center gap-3 rounded-control px-2 text-[14.5px] hover:bg-surface-2/60">
                      <Dot done={page.completion.percent === 100} />
                      <span className="min-w-0 flex-1 text-text-strong">پروفایل شرکت</span>
                      <span className="text-xs text-muted">{`${toPersianDigits(String(page.completion.percent))}٪`}</span>
                    </Link>
                  </li>
                </ul>
                <p className="mt-4 text-xs leading-6 text-muted">پاسخ‌ها چند لحظه بعد از هر تغییر خودکار ذخیره می‌شود. هم‌تیمی‌های شما هم همین پیش‌نویس را می‌بینند.</p>
              </Card>
              {editable ? (
                <Button variant="ghost" className="w-full text-danger" onClick={() => setDialog('discard')}><Trash2 className="size-4" aria-hidden /> حذف پیش‌نویس</Button>
              ) : null}
            </aside>
          </div>
        </>
      ) : null}

      <Dialog
        open={dialog === 'submit'}
        onClose={() => !busy && setDialog(null)}
        title="ارسال نهایی درخواست"
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setDialog(null)}>بازگشت</Button>
            <Button variant="accent" loading={busy} onClick={() => void submit()}><Send className="size-4" aria-hidden /> ارسال درخواست</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>{`درخواست شما برای «${detail.program.title}» فرستاده می‌شود و مراحل پذیرش شروع می‌شود.`}</p>
          <p>پاسخ‌ها و اطلاعات پروفایل در همین لحظه ثبت می‌شود و بعد از ارسال تغییر نمی‌کند؛ فقط راه‌های تماس شرکت را می‌توانید به‌روز کنید.</p>
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'discard'}
        onClose={() => !busy && setDialog(null)}
        title="حذف پیش‌نویس درخواست"
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setDialog(null)}>انصراف</Button>
            <Button variant="destructive" loading={busy} onClick={() => void discard()}>حذف پیش‌نویس</Button>
          </>
        }
      >
        <p>همه‌ی پاسخ‌های این پیش‌نویس پاک می‌شود. اگر بخواهید، می‌توانید دوباره برای همین برنامه یا برنامه‌ی دیگری درخواست را شروع کنید.</p>
      </Dialog>
    </div>
  );
}

function SaveStatus({ save, detail, editable }: { save: SaveState; detail: ApplicationDetail; editable: boolean }) {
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
    text = save.kind === 'stale' ? 'ذخیره نشد' : 'ذخیره نشد؛ دوباره تلاش می‌شود';
  } else text = detail.updatedBy ? `آخرین ذخیره: ${detail.updatedBy.fullName}، ${formatSince(new Date(detail.updatedAt))}` : 'پاسخ‌ها خودکار ذخیره می‌شود';
  return (
    <div role="status" aria-live="polite" className={cn('flex items-center gap-1.5 text-sm', tone)}>
      {icon}
      <span>{text}</span>
    </div>
  );
}

function Dot({ done, warn }: { done: boolean; warn?: boolean }) {
  return (
    <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', done ? 'bg-primary text-on-primary' : warn ? 'bg-danger-soft text-danger' : 'border border-border-strong text-muted')}>
      {done ? <Check className="size-3.5" aria-hidden /> : warn ? <CircleAlert className="size-3.5" aria-hidden /> : <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      <span className="sr-only">{done ? 'کامل' : warn ? 'نیاز به اصلاح' : 'ناقص'}</span>
    </span>
  );
}

function StepNav({ sections, step, progress, touched, onGo }: { sections: FormDefinition['sections']; step: number; progress: ReturnType<typeof applicationProgress> | null; touched: Set<string>; onGo: (i: number) => void }) {
  const items = [...sections.map((s) => s.title), 'بازبینی و ارسال'];
  return (
    <nav aria-label="بخش‌های فرم درخواست" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <ol className="flex min-w-max gap-2">
        {items.map((title, i) => {
          const s = progress?.sections[i];
          const current = i === step;
          const done = s ? s.done : false;
          const warn = s ? touched.has(s.id) && s.invalid > 0 : false;
          return (
            <li key={`${i}-${title}`}>
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-control border px-3 text-[14.5px] font-medium transition-colors',
                  current ? 'border-text-strong bg-text-strong text-bg' : 'border-border bg-surface text-text hover:bg-surface-2',
                )}
              >
                <span className={cn('grid size-6 place-items-center rounded-full text-xs font-semibold', current ? 'bg-bg text-text-strong' : done ? 'bg-primary text-on-primary' : warn ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-muted')}>
                  {done && !current ? <Check className="size-3.5" aria-hidden /> : i === sections.length ? <ClipboardList className="size-3.5" aria-hidden /> : n(i + 1)}
                </span>
                <span className="max-w-[26ch] truncate">{title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Review({
  detail,
  form,
  answers,
  files,
  page,
  blockers,
  editable,
  onEdit,
  onSubmit,
}: {
  detail: ApplicationDetail;
  form: FormDefinition;
  answers: Answers;
  files: Record<string, FileMeta>;
  page: ApplicationPage;
  blockers: string[];
  editable: boolean;
  onEdit: (step: number) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-6">
      <Card className="p-5 md:p-6">
        <h2 className="text-lg font-semibold">بازبینی پیش از ارسال</h2>
        <p className="mt-1 text-sm text-muted">همه‌ی آن‌چه فرستاده می‌شود این‌جاست. بعد از ارسال، همین نسخه برای کارشناسان پذیرش ثبت می‌شود.</p>
        {blockers.length ? (
          <ul className="mt-5 space-y-2" aria-label="مواردی که پیش از ارسال باید درست شود">
            {blockers.map((b) => (
              <li key={b} className="flex items-start gap-2 rounded-control bg-warning-soft px-3 py-2.5 text-[14.5px] text-text-strong">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                {b}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-5 flex items-center gap-2 rounded-control bg-success-soft px-3 py-2.5 text-[14.5px] text-text-strong">
            <CircleCheck className="size-4 text-success" aria-hidden /> همه‌چیز برای ارسال آماده است.
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="accent" size="lg" disabled={!editable || blockers.length > 0} onClick={onSubmit}><Send className="size-4" aria-hidden /> ارسال درخواست</Button>
          <span className="text-sm text-muted">قبل از ارسال، یک بار دیگر تأیید می‌خواهیم.</span>
        </div>
      </Card>

      <ProfileSummary profile={detail.profile} team={detail.team} title="پروفایل شرکت" action={page.completion.percent < 100 ? <Link href={COMPANY_BASE} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>تکمیل پروفایل</Link> : <Link href={COMPANY_BASE} className="text-sm font-medium text-link hover:underline">ویرایش</Link>} />

      <AnswerList form={form} answers={answers} files={files} onEdit={editable ? onEdit : undefined} />
    </div>
  );
}

// ── submitted ─────────────────────────────────────────────────────────────────

function Submitted({ detail }: { detail: ApplicationDetail }) {
  return (
    <div className="space-y-6">
      {detail.decision ? <DecisionCard d={detail.decision} /> : null}
      <Card className={cn('relative overflow-hidden p-6 md:p-7', detail.decision && 'hidden')}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-success-soft text-success"><CircleCheck className="size-6" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">درخواست شما ارسال شد</h2>
              <Badge tone="success" dot>{APPLICATION_STATUS_LABELS.submitted}</Badge>
            </div>
            <p className="mt-1 text-[15px] leading-7 text-muted">
              {`برنامه: ${detail.program.title}`}
              <br />
              {detail.submittedAt ? `ارسال در ${formatJalaliDateTime(new Date(detail.submittedAt))}${detail.submittedBy ? ` توسط ${detail.submittedBy.fullName}` : ''}` : null}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <InfoRequests requests={detail.requests} />
          <Card className="min-w-0">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-lg font-semibold">مراحل پذیرش</h2>
              <p className="mt-0.5 text-sm text-muted">به همین ترتیب انجام می‌شود؛ زمان هر مرحله و نتیجه‌ی آن به شما اعلام می‌شود.</p>
            </div>
            <StageSteps stages={detail.stages} />
          </Card>
          {detail.form ? <AnswerList form={detail.form.definition} answers={detail.answers} files={detail.files} note={`نسخه‌ی ${n(detail.form.version)} فرم «${detail.form.name}»`} title="پاسخ‌های ارسال‌شده" /> : null}
        </div>
        <div className="min-w-0 space-y-6">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><History className="size-5 text-muted" aria-hidden /> سابقه‌ی درخواست</h2>
            <ol className="mt-4 space-y-3 border-s border-border ps-4">
              {detail.history.map((h, i) => (
                <li key={`${h.at}-${i}`} className="relative">
                  <span className={cn('absolute -start-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-surface', i === 0 ? 'bg-primary' : 'bg-border-strong')} aria-hidden />
                  <div className="font-medium text-text-strong">{h.label}</div>
                  <div className="text-sm text-muted">{day(h.at)}</div>
                </li>
              ))}
            </ol>
          </Card>
          <ProfileSummary profile={detail.profile} team={detail.team} title="پروفایل در زمان ارسال" note="این نسخه ثابت می‌ماند؛ تغییرات بعدی پروفایل جدا ثبت می‌شود." />
        </div>
      </div>
    </div>
  );
}

// ── shared pieces ─────────────────────────────────────────────────────────────

function ProfileSummary({ profile, team, title, note, action }: { profile: ApplicationDetail['profile']; team: ApplicationDetail['team']; title: string; note?: string; action?: ReactNode }) {
  const rows: [string, string | null][] = [
    ['نام', profile.name],
    ['نوع', LEGAL_KIND_LABELS[profile.legalKind]],
    ['شناسه‌ی ملی', profile.nationalId ? toPersianDigits(profile.nationalId) : null],
    ['صنعت', profile.sector],
    ['شهر', profile.city],
    ['صادرات', profile.exportStatus ? EXPORT_STATUS_LABELS[profile.exportStatus] : null],
    ['تلفن', profile.phone ? toPersianDigits(profile.phone) : null],
  ];
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {note ? <p className="mt-1 text-sm text-muted">{note}</p> : null}
      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-[14.5px] sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className={cn('break-words', v ? 'text-text-strong' : 'text-muted')}>{v ?? 'وارد نشده'}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 border-t border-border pt-4">
        <div className="text-xs text-muted">{`اعضای تیم (${n(team.length)} نفر)`}</div>
        <ul className="mt-2 flex flex-wrap gap-2">
          {team.map((t, i) => (
            <li key={`${t.fullName}-${i}`} className="rounded-full bg-surface-2 px-3 py-1 text-sm text-text">
              {t.fullName}
              <span className="text-muted">{` · ${t.title ?? MEMBER_ROLE_LABELS[t.role]}`}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/** Read-only answers of an application. `fileBase` is the download path prefix (the company's own by default). */
export function AnswerList({ form, answers, files, onEdit, title = 'پاسخ‌ها', note, fileBase }: { form: FormDefinition; answers: Answers; files: Record<string, FileMeta>; onEdit?: (step: number) => void; title?: string; note?: string; fileBase?: string }) {
  let q = 0;
  return (
    <Card className="min-w-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        {note ? <p className="mt-0.5 text-sm text-muted">{note}</p> : null}
      </div>
      <div className="divide-y divide-border">
        {form.sections.map((s, si) => (
          <section key={s.id} aria-labelledby={`ans-${s.id}`} className="px-5 py-5">
            <div className="flex items-center justify-between gap-3">
              <h3 id={`ans-${s.id}`} className="font-semibold text-text-strong">{s.title}</h3>
              {onEdit ? (
                <Button variant="ghost" size="sm" onClick={() => onEdit(si)} aria-label={`ویرایش بخش ${s.title}`}><Pencil className="size-4" aria-hidden /> ویرایش</Button>
              ) : null}
            </div>
            <dl className="mt-3 space-y-3">
              {s.fields.map((f) => {
                q += 1;
                const v = answers[f.id];
                const empty = isEmptyAnswer(v);
                return (
                  <div key={f.id}>
                    <dt className="text-sm text-muted">{`${n(q)}. ${f.label}`}</dt>
                    <dd className={cn('mt-0.5 whitespace-pre-line text-[15px] leading-7', empty ? (f.required ? 'text-danger' : 'text-muted') : 'text-text-strong')}>
                      {empty ? (
                        f.required ? 'پاسخ داده نشده' : 'بدون پاسخ'
                      ) : f.type === 'file' && Array.isArray(v) ? (
                        <ul className="space-y-1">
                          {v.map((fid) => (
                            <li key={fid}>
                              <a href={fileBase ? `${fileBase}/${fid}` : fileHref(fid)} className="text-link hover:underline" dir="auto">{files[fid]?.name ?? 'فایل'}</a>
                              {files[fid] ? <span className="text-sm text-muted">{` · ${formatBytes(files[fid].size)}`}</span> : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        formatAnswer(f, v!)
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        ))}
      </div>
    </Card>
  );
}

function formatAnswer(f: FormField, v: AnswerValue): string {
  const option = (id: string) => f.options?.find((o) => o.id === id)?.label ?? id;
  switch (f.type) {
    case 'yes_no':
      return v === true ? 'بله' : 'خیر';
    case 'single_choice':
      return option(String(v));
    case 'multi_choice':
      return Array.isArray(v) ? v.map(option).join('، ') : String(v);
    case 'number':
    case 'score':
      return typeof v === 'number' ? formatNumber(v) : String(v);
    case 'date':
      return typeof v === 'string' ? day(v) : String(v);
    default:
      return String(v);
  }
}
