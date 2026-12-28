'use client';

import {
  CONDITION_STATUS_LABELS,
  INFO_REQUEST_MAX,
  INFO_REQUEST_STATUS_LABELS,
  STAGE_EVALUATOR_LABELS,
  STAGE_STATE_LABELS,
  type CoachAdmissionView,
  type ConditionStatus,
  type ConditionVerdict,
  type DecisionView,
  type StaffConditionView,
  type InfoRequest,
  type StageProgress,
} from '@radar/contracts';
import { Badge, Button, Card, Field, Textarea, cn } from '@radar/ui';
import { AlertTriangle, Check, CircleDot, ClipboardCheck, FileText, Gavel, Lock, MessageSquareReply, PenLine, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatBytes, formatJalaliDate, toPersianDigits } from '@/lib/format';
import { OutcomeBadge } from '@/components/council/outcome';
import { coachEvaluationHref, scoreText } from './bits';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });
const n = (v: number) => toPersianDigits(String(v));
const REQUEST_TONE: Record<InfoRequest['status'], 'warning' | 'primary' | 'success'> = { open: 'warning', answered: 'primary', closed: 'success' };

/** Admission stages, internal results and follow-up requests of one applicant (Coach spec §3.3, P-38). */
export function AdmissionPanel({ initial, companyId }: { initial: CoachAdmissionView; companyId: string }) {
  const [view, setView] = useState(initial);
  return (
    <Card className="min-w-0" id="admission">
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardCheck className="size-5 text-muted" aria-hidden /> پذیرش و ارزیابی</h2>
          <p className="mt-0.5 text-sm text-muted">{view.programTitle} · امتیازها و یادداشت‌ها داخلی است؛ شرکت فقط نام مرحله را می‌بیند.</p>
        </div>
        {!view.active ? <Badge tone="neutral">پذیرش این شرکت بسته است</Badge> : null}
      </div>
      <ol className="divide-y divide-border">
        {view.stages.map((s, i) => (
          <StageRow key={s.kind} s={s} index={i} applicationId={view.applicationId} active={view.active} />
        ))}
      </ol>
      {view.decision ? <Decision d={view.decision} applicationId={view.applicationId} companyId={companyId} onChange={setView} /> : null}
      <Requests view={view} onChange={setView} />
    </Card>
  );
}

function StageIcon({ s, index }: { s: StageProgress; index: number }) {
  const base = 'grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold';
  if (s.state === 'done') return <span className={cn(base, 'bg-primary text-on-primary')}><Check className="size-4" aria-hidden /></span>;
  if (s.state === 'held') return <span className={cn(base, 'bg-warning-soft text-warning')}><AlertTriangle className="size-4" aria-hidden /></span>;
  if (s.state === 'current') return <span className={cn(base, 'border-2 border-primary text-link')}>{n(index + 1)}</span>;
  return <span className={cn(base, 'border border-border-strong text-muted')}>{n(index + 1)}</span>;
}

function StageRow({ s, index, applicationId, active }: { s: StageProgress; index: number; applicationId: string; active: boolean }) {
  const e = s.evaluation;
  const who = s.kind === 'application' ? 'شرکت' : s.evaluatorRole ? STAGE_EVALUATOR_LABELS[s.evaluatorRole] : '—';
  return (
    <li className="flex gap-3 px-5 py-4">
      <StageIcon s={s} index={index} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-text-strong">{s.label}</span>
          {s.state === 'current' ? <Badge tone="primary">{STAGE_STATE_LABELS.current}</Badge> : s.state === 'held' ? <Badge tone="warning">{STAGE_STATE_LABELS.held}</Badge> : null}
        </div>
        <div className="mt-0.5 text-[13px] text-muted">{who}{s.passScore !== null && s.scored ? ` · حد نصاب ${toPersianDigits(String(s.passScore))}` : ''}</div>
        {e?.status === 'submitted' ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
            {s.scored ? (
              <span className={cn('font-semibold tabular', e.passed === false ? 'text-warning' : 'text-text-strong')}>امتیاز {scoreText(e.score, e.scale)}</span>
            ) : (
              <span className="text-text">بدون امتیاز</span>
            )}
            <span className="text-muted">{[e.evaluator?.fullName, e.submittedAt ? day(e.submittedAt) : null].filter(Boolean).join(' · ')}</span>
            <Link href={coachEvaluationHref(e.id)} className="font-medium text-link hover:underline">دیدن ارزیابی</Link>
          </div>
        ) : null}
        {s.council ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
            {s.council.result ? (
              <>
                <OutcomeBadge outcome={s.council.result.outcome} />
                <span className="font-semibold tabular text-text-strong">میانگین {s.council.result.score.toLocaleString('fa-IR', { maximumFractionDigits: 2 })}</span>
              </>
            ) : null}
            <span className="text-muted">ارزیابی اعضا: {n(s.council.submitted)} از {n(s.council.members)}</span>
          </div>
        ) : null}
        {s.state === 'current' && s.kind !== 'application' ? <CurrentAction s={s} applicationId={applicationId} active={active} /> : null}
      </div>
    </li>
  );
}

function CurrentAction({ s, applicationId, active }: { s: StageProgress; applicationId: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const e = s.evaluation;
  if (!s.yours) return <p className="mt-2 text-[13.5px] text-muted">این مرحله با {s.evaluatorRole ? STAGE_EVALUATOR_LABELS[s.evaluatorRole] : 'نقش دیگری'} است؛ نتیجه بعد از ثبت همین‌جا دیده می‌شود.</p>;
  if (!s.formReady) return <p className="mt-2 flex items-center gap-1.5 text-[13.5px] text-warning"><AlertTriangle className="size-4" aria-hidden /> مدیر هنوز فرم ارزیابی این مرحله را تعیین نکرده است.</p>;
  if (e && !e.mine) return <p className="mt-2 flex items-center gap-1.5 text-[13.5px] text-muted"><Lock className="size-4" aria-hidden /> {e.evaluator?.fullName ?? 'همکار شما'} ارزیابی این مرحله را شروع کرده است.</p>;
  if (!active) return null;
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>(`/coach/admission/applications/${applicationId}/evaluations`, { method: 'POST', body: { stage: s.kind } });
      router.push(coachEvaluationHref(id));
    } catch (err) {
      setError((err as ClientApiError).message);
      setBusy(false);
    }
  };
  return (
    <div className="mt-3">
      <Button variant="accent" onClick={start} loading={busy}>
        <PenLine className="size-4" aria-hidden />
        {e ? 'ادامه‌ی ارزیابی' : `شروع ${s.label}`}
      </Button>
      {error ? <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}

function Requests({ view, onChange }: { view: CoachAdmissionView; onChange: (v: CoachAdmissionView) => void }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setBusy('new');
    setError(null);
    try {
      const v = await api<CoachAdmissionView>(`/coach/admission/applications/${view.applicationId}/requests`, { method: 'POST', body: { body } });
      onChange(v);
      setBody('');
    } catch (err) {
      const e = err as ClientApiError;
      setError(e.fields?.body ?? e.message);
    } finally {
      setBusy(null);
    }
  };
  const close = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      onChange(await api<CoachAdmissionView>(`/coach/admission/applications/${view.applicationId}/requests/${id}/close`, { method: 'POST' }));
    } catch (err) {
      setError((err as ClientApiError).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="border-t border-border px-5 py-5">
      <h3 className="font-semibold text-text-strong">مدارک و اطلاعات تکمیلی</h3>
      <p className="mt-0.5 text-sm text-muted">متن درخواست را شرکت در فضای کاری خودش می‌بیند و پاسخ می‌دهد.</p>
      {view.requests.length ? (
        <ul className="mt-4 space-y-3">
          {view.requests.map((r) => (
            <li key={r.id} className="rounded-[12px] border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={REQUEST_TONE[r.status]} dot>{INFO_REQUEST_STATUS_LABELS[r.status]}</Badge>
                <span className="text-[13px] text-muted">{[r.requestedBy?.fullName, day(r.createdAt)].filter(Boolean).join(' · ')}</span>
              </div>
              <p className="mt-2 whitespace-pre-line break-words leading-7 text-text-strong">{r.body}</p>
              {r.reply ? (
                <div className="mt-3 rounded-[10px] bg-surface-2 px-3.5 py-3">
                  <div className="flex items-center gap-1.5 text-[13px] text-muted"><MessageSquareReply className="size-4" aria-hidden /> پاسخ {r.reply.by?.fullName ?? 'شرکت'} · {day(r.reply.at)}</div>
                  <p className="mt-1 whitespace-pre-line break-words leading-7 text-text">{r.reply.body}</p>
                </div>
              ) : null}
              {r.status !== 'closed' ? (
                <div className="mt-3">
                  <Button size="sm" variant="secondary" onClick={() => close(r.id)} loading={busy === r.id}>
                    <Check className="size-4" aria-hidden />
                    تکمیل شد
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted"><CircleDot className="size-4" aria-hidden /> درخواستی فرستاده نشده است.</p>
      )}
      {view.canRequest ? (
        <div className="mt-4 space-y-3">
          <Field id="info-request" label="درخواست تازه" hint="مثلاً: «گواهی ثبت شرکت و کارت بازرگانی را در بخش مدارک بارگذاری کنید.»" error={error ?? undefined}>
            <Textarea id="info-request" rows={3} maxLength={INFO_REQUEST_MAX} value={body} onChange={(e) => setBody(e.target.value)} aria-invalid={!!error} />
          </Field>
          <Button variant="secondary" onClick={send} loading={busy === 'new'} disabled={body.trim().length < 10}>
            <Send className="size-4" aria-hidden />
            فرستادن برای شرکت
          </Button>
        </div>
      ) : error ? (
        <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p>
      ) : null}
    </div>
  );
}

const CONDITION_TONE: Record<ConditionStatus, 'neutral' | 'primary' | 'warning' | 'success'> = { pending: 'neutral', submitted: 'primary', needs_changes: 'warning', met: 'success' };
/** Staff wording of a condition's status (the company-facing labels speak to the company). */
const STAFF_CONDITION_LABELS: Record<ConditionStatus, string> = { pending: 'منتظر ارسال شرکت', submitted: 'منتظر بررسی شما', needs_changes: 'برگشت برای اصلاح', met: CONDITION_STATUS_LABELS.met };

/** The announced decision and, for a conditional admission, verifying each condition (P-41). */
function Decision({ d, applicationId, companyId, onChange }: { d: DecisionView; applicationId: string; companyId: string; onChange: (v: CoachAdmissionView) => void }) {
  const met = d.conditions.filter((c) => c.status === 'met').length;
  return (
    <div className="border-t border-border px-5 py-5" id="decision">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-text-strong"><Gavel className="size-4 text-muted" aria-hidden /> نتیجه‌ی اعلام‌شده</h3>
        <OutcomeBadge outcome={d.outcome} />
      </div>
      <p className="mt-1 text-[13px] text-muted">{[d.announcedBy?.fullName, day(d.announcedAt)].filter(Boolean).join(' · ')}{d.score !== null ? ` · امتیاز شورا ${n(Number(d.score.toFixed(2)))}` : ''}</p>
      <p className="mt-3 whitespace-pre-line break-words rounded-[10px] bg-surface-2 px-3.5 py-3 leading-7 text-text">{d.message}</p>
      {d.conditions.length ? (
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-text-strong">شرط‌های پذیرش</h3>
            <span className="text-sm text-muted">{d.conditionsMetAt ? `همه تأیید شد · ${day(d.conditionsMetAt)}` : `${n(met)} از ${n(d.conditions.length)} تأیید شده`}</span>
          </div>
          <p className="mt-0.5 text-sm text-muted">بازخورد شما را شرکت می‌بیند؛ یادداشت داخلی فقط برای کادر برنامه است. با تأیید همه‌ی شرط‌ها، شرکت وارد برنامه می‌شود.</p>
          <ol className="mt-4 space-y-3">
            {d.conditions.map((c, i) => <ConditionReview key={c.id} c={c} index={i} applicationId={applicationId} companyId={companyId} onChange={onChange} />)}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

function ConditionReview({ c, index, applicationId, companyId, onChange }: { c: StaffConditionView; index: number; applicationId: string; companyId: string; onChange: (v: CoachAdmissionView) => void }) {
  const [verdict, setVerdict] = useState<ConditionVerdict | null>(null);
  const [feedback, setFeedback] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const router = useRouter();
  const send = async () => {
    if (!verdict) return;
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      const v = await api<CoachAdmissionView | null>(`/coach/admission/applications/${applicationId}/conditions/${c.id}/review`, { method: 'POST', body: { verdict, feedback, note } });
      if (v) onChange(v);
      else router.refresh();
    } catch (err) {
      const e = err as ClientApiError;
      if (e.fields?.feedback) setFieldError(e.fields.feedback);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="rounded-[12px] border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] text-muted">شرط {n(index + 1)}</div>
          <div className="font-semibold text-text-strong">{c.title}</div>
        </div>
        <Badge tone={CONDITION_TONE[c.status]} dot>{STAFF_CONDITION_LABELS[c.status]}</Badge>
      </div>
      <p className="mt-2 whitespace-pre-line break-words text-[14.5px] leading-7 text-text">{c.description}</p>
      {c.evidence ? <p className="mt-1 text-[13px] text-muted">مدرک لازم: {c.evidence}</p> : null}
      {c.response || c.files.length ? (
        <div className="mt-3 rounded-[10px] bg-surface-2 px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[13px] text-muted"><MessageSquareReply className="size-4" aria-hidden /> پاسخ {c.submittedBy?.fullName ?? 'شرکت'}{c.submittedAt ? ` · ${day(c.submittedAt)}` : ''}</div>
          {c.response ? <p className="mt-1 whitespace-pre-line break-words leading-7 text-text">{c.response}</p> : null}
          {c.files.length ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {c.files.map((f) => (
                <li key={f.id}>
                  <a href={`/api/coach/companies/${companyId}/files/${f.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-control border border-border bg-surface px-3 text-[14px] text-link hover:underline">
                    <FileText className="size-4 shrink-0 text-muted" aria-hidden />
                    <span className="max-w-[14rem] truncate">{f.name}</span>
                    <span className="text-[12.5px] tabular text-muted">{formatBytes(f.size)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {c.feedback || c.reviewNote ? (
        <div className="mt-3 space-y-1 text-[13.5px] leading-6">
          {c.feedback ? <p><span className="text-muted">بازخورد به شرکت: </span>{c.feedback}</p> : null}
          {c.reviewNote ? <p><span className="text-muted">یادداشت داخلی: </span>{c.reviewNote}</p> : null}
          {c.reviewedAt ? <p className="text-[12.5px] text-muted">{[c.reviewedBy?.fullName, day(c.reviewedAt)].filter(Boolean).join(' · ')}</p> : null}
        </div>
      ) : null}
      {c.status === 'submitted' ? (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label={`نتیجه‌ی بررسی «${c.title}»`}>
            <Button size="sm" variant={verdict === 'met' ? 'primary' : 'secondary'} aria-pressed={verdict === 'met'} onClick={() => setVerdict('met')}>
              <Check className="size-4" aria-hidden /> تأیید شرط
            </Button>
            <Button size="sm" variant={verdict === 'needs_changes' ? 'primary' : 'secondary'} aria-pressed={verdict === 'needs_changes'} onClick={() => setVerdict('needs_changes')}>
              <PenLine className="size-4" aria-hidden /> نیاز به اصلاح
            </Button>
          </div>
          {verdict ? (
            <>
              <Field id={`fb-${c.id}`} label={verdict === 'needs_changes' ? 'چه چیزی باید اصلاح شود؟' : 'بازخورد به شرکت (اختیاری)'} hint="این متن را شرکت می‌بیند." error={fieldError}>
                <Textarea id={`fb-${c.id}`} rows={2} maxLength={1500} value={feedback} onChange={(e) => setFeedback(e.target.value)} aria-invalid={!!fieldError} />
              </Field>
              <Field id={`note-${c.id}`} label="یادداشت داخلی (اختیاری)" hint="فقط کادر برنامه می‌بیند.">
                <Textarea id={`note-${c.id}`} rows={2} maxLength={1500} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <Button variant="accent" onClick={send} loading={busy} disabled={verdict === 'needs_changes' && feedback.trim().length < 10}>
                <Send className="size-4" aria-hidden /> ثبت بررسی
              </Button>
            </>
          ) : null}
          {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
        </div>
      ) : null}
    </li>
  );
}
