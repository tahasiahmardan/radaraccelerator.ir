'use client';

import {
  CORRECTIVE_OWNER_LABELS,
  CORRECTIVE_STATUS_LABELS,
  ISSUE_KIND_LABELS,
  ISSUE_KINDS,
  ISSUE_LIMITS,
  ISSUE_SEVERITIES,
  ISSUE_SEVERITY_LABELS,
  type CoachIssuesView,
  type CorrectiveActionView,
  type IssueKind,
  type IssueSeverity,
  type IssueView,
} from '@radar/contracts';
import { Alert, Badge, Button, Card, cn, Dialog, Field, Input, Select, StatePanel, Textarea } from '@radar/ui';
import { CheckCircle2, Circle, CircleSlash, Pencil, Plus, RotateCcw, ShieldAlert, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';
import { actionBody, ActionRows, blankAction, type ActionRow } from './action-rows';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });
const ymdDay = (ymd: string) => formatJalaliDate(new Date(`${ymd}T12:00:00Z`), { day: 'numeric', month: 'long' });
const n = (v: number) => toPersianDigits(String(v));
const SEVERITY_TONE: Record<IssueSeverity, 'danger' | 'warning' | 'neutral'> = { high: 'danger', medium: 'warning', low: 'neutral' };
type Filter = 'open' | 'resolved' | 'all';
type Draft = { kind: IssueKind; severity: IssueSeverity; title: string; description: string };

function useCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const run = async (url: string, method: 'POST' | 'PUT', body: object): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api(url, { method, body });
      router.refresh();
      return true;
    } catch (e) {
      const err = e as ClientApiError;
      setError(err.message);
      setFields(err.fields ?? {});
      return false;
    } finally {
      setBusy(false);
    }
  };
  const clear = () => {
    setError(null);
    setFields({});
  };
  return { busy, error, fields, run, clear };
}

function IssueFields({ d, set, errors, prefix = 'is' }: { d: Draft; set: (p: Partial<Draft>) => void; errors: Record<string, string>; prefix?: string }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${prefix}-kind`} label="نوع" required error={errors.kind}>
          <Select id={`${prefix}-kind`} value={d.kind} onChange={(e) => set({ kind: e.target.value as IssueKind })}>
            {ISSUE_KINDS.map((k) => <option key={k} value={k}>{ISSUE_KIND_LABELS[k]}</option>)}
          </Select>
        </Field>
        <Field id={`${prefix}-severity`} label="شدت" required error={errors.severity}>
          <Select id={`${prefix}-severity`} value={d.severity} onChange={(e) => set({ severity: e.target.value as IssueSeverity })}>
            {ISSUE_SEVERITIES.map((k) => <option key={k} value={k}>{ISSUE_SEVERITY_LABELS[k]}</option>)}
          </Select>
        </Field>
      </div>
      <Field id={`${prefix}-title`} label="عنوان" required error={errors.title}>
        <Input id={`${prefix}-title`} maxLength={ISSUE_LIMITS.titleMax} value={d.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field id={`${prefix}-desc`} label="شرح" optional hint="چه شده، از کی، و چه اثری بر پیشرفت شرکت دارد." error={errors.description}>
        <Textarea id={`${prefix}-desc`} rows={4} maxLength={ISSUE_LIMITS.descriptionMax} value={d.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
    </div>
  );
}

function NewIssue({ view, base, onDone }: { view: CoachIssuesView; base: string; onDone: () => void }) {
  const [d, setD] = useState<Draft>({ kind: 'execution', severity: 'medium', title: '', description: '' });
  const [rows, setRows] = useState<ActionRow[]>([blankAction()]);
  const call = useCall();
  const save = async () => {
    const actions = rows.filter((r) => r.title.trim()).map(actionBody);
    if (await call.run(base, 'POST', { ...d, title: d.title.trim(), description: d.description.trim(), actions })) onDone();
  };
  return (
    <Dialog
      open
      onClose={() => !call.busy && onDone()}
      title="ثبت مشکل یا ریسک"
      className="max-w-2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onDone} disabled={call.busy}>انصراف</Button>
          <Button variant="accent" onClick={save} loading={call.busy}>ثبت</Button>
        </>
      }
    >
      <div className="space-y-5">
        <IssueFields d={d} set={(p) => setD((x) => ({ ...x, ...p }))} errors={call.fields} />
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text-strong">اقدام‌های اصلاحی <span className="font-normal text-muted">(اختیاری؛ بعداً هم می‌شود افزود)</span></h3>
          <ActionRows rows={rows} setRows={setRows} people={view.people} errors={call.fields} prefix="is-a" />
          {rows.length < ISSUE_LIMITS.actionsMax ? <Button variant="secondary" size="sm" onClick={() => setRows((xs) => [...xs, blankAction()])}><Plus aria-hidden /> افزودن اقدام</Button> : null}
        </div>
        {call.error ? <Alert tone="danger" title="ثبت نشد">{call.error}</Alert> : null}
      </div>
    </Dialog>
  );
}

function ActionItem({ a, url, editable }: { a: CorrectiveActionView; url: string; editable: boolean }) {
  const call = useCall();
  const set = (status: 'open' | 'done' | 'cancelled') => call.run(`${url}/${a.id}`, 'POST', { status });
  const who = [CORRECTIVE_OWNER_LABELS[a.owner], a.ownerUser?.fullName].filter(Boolean).join('، ');
  return (
    <li className="flex items-start gap-3 py-3">
      {a.status === 'done' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden /> : a.status === 'cancelled' ? <CircleSlash className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden /> : <Circle className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />}
      <div className="min-w-0 flex-1">
        <div className={cn('break-words text-[14.5px]', a.status === 'cancelled' ? 'text-muted line-through' : 'text-text-strong')}>{a.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
          <span>مسئول: {who}</span>
          {a.dueOn ? <span>مهلت: {ymdDay(a.dueOn)}</span> : null}
          {a.overdue ? <Badge tone="danger">عقب‌افتاده</Badge> : null}
          {a.status !== 'open' ? <span>{CORRECTIVE_STATUS_LABELS[a.status]}{a.doneAt ? ` ${day(a.doneAt)}` : ''}{a.by ? `، ${a.by.fullName}` : ''}</span> : null}
        </div>
        {call.error ? <p role="alert" className="mt-1 text-[13px] text-danger">{call.error}</p> : null}
      </div>
      {editable ? (
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {a.status === 'open' ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => set('done')} loading={call.busy} aria-label={`انجام شد: ${a.title}`}>انجام شد</Button>
              <Button size="sm" variant="ghost" onClick={() => set('cancelled')} disabled={call.busy} aria-label={`لغو: ${a.title}`}>لغو</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => set('open')} loading={call.busy} aria-label={`بازگرداندن: ${a.title}`}><RotateCcw aria-hidden /> باز</Button>
          )}
        </div>
      ) : null}
    </li>
  );
}

function IssueCard({ issue, view, base }: { issue: IssueView; view: CoachIssuesView; base: string }) {
  const [mode, setMode] = useState<null | 'action' | 'edit' | 'resolve'>(null);
  const [rows, setRows] = useState<ActionRow[]>([blankAction()]);
  const [d, setD] = useState<Draft>({ kind: issue.kind, severity: issue.severity, title: issue.title, description: issue.description });
  const [resolution, setResolution] = useState('');
  const call = useCall();
  const url = `${base}/${issue.id}`;
  const open = issue.status === 'open';
  const editable = view.editable;
  const close = () => {
    setMode(null);
    call.clear();
  };
  const openActions = issue.actions.filter((a) => a.status === 'open').length;
  return (
    <Card role="article" className="min-w-0 p-5" aria-labelledby={`issue-${issue.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={SEVERITY_TONE[issue.severity]} dot>شدت {ISSUE_SEVERITY_LABELS[issue.severity]}</Badge>
        <Badge tone="neutral">{ISSUE_KIND_LABELS[issue.kind]}</Badge>
        {open ? <Badge tone="primary">باز</Badge> : <Badge tone="success" dot>حل شد</Badge>}
      </div>
      <h3 id={`issue-${issue.id}`} className="mt-2 break-words text-[17px] font-semibold text-text-strong">{issue.title}</h3>
      <p className="mt-0.5 text-[13px] text-muted">{[issue.createdBy?.fullName, day(issue.createdAt)].filter(Boolean).join('، ')}</p>
      {issue.description ? <p className="mt-2 whitespace-pre-line break-words leading-7 text-text">{issue.description}</p> : null}
      {!open && issue.resolution ? (
        <div className="mt-3 rounded-control bg-success-soft px-3.5 py-2.5 text-[14px] leading-7 text-text">
          <span className="font-semibold text-text-strong">نتیجه: </span>{issue.resolution}
          <div className="text-[12.5px] text-muted">{[issue.resolvedBy?.fullName, issue.resolvedAt ? day(issue.resolvedAt) : null].filter(Boolean).join('، ')}</div>
        </div>
      ) : null}

      <div className="mt-4 border-t border-border pt-2">
        <h4 className="pt-1 text-sm font-semibold text-text-strong">اقدام‌های اصلاحی {issue.actions.length ? <span className="font-normal text-muted">({n(openActions)} باز از {n(issue.actions.length)})</span> : null}</h4>
        {issue.actions.length ? (
          <ul className="divide-y divide-border">
            {issue.actions.map((a) => <ActionItem key={a.id} a={a} url={`${url}/actions`} editable={editable} />)}
          </ul>
        ) : (
          <p className="py-2 text-[13.5px] text-muted">هنوز اقدامی تعریف نشده است.</p>
        )}
      </div>

      {mode === 'action' ? (
        <div className="mt-3 space-y-3">
          <ActionRows rows={rows} setRows={setRows} people={view.people} errors={call.fields} prefix={`ia-${issue.id.slice(0, 6)}-`} removable={false} />
          {call.error ? <Alert tone="danger" title="افزوده نشد">{call.error}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={close} disabled={call.busy}>انصراف</Button>
            <Button size="sm" loading={call.busy} onClick={async () => { if (await call.run(`${url}/actions`, 'POST', actionBody(rows[0]!))) { setRows([blankAction()]); close(); } }}>افزودن</Button>
          </div>
        </div>
      ) : editable ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {open ? (
            <>
              <Button size="sm" variant="secondary" onClick={() => setMode('action')}><Plus aria-hidden /> اقدام اصلاحی</Button>
              <Button size="sm" variant="ghost" onClick={() => setMode('edit')}><Pencil aria-hidden /> ویرایش</Button>
              <Button size="sm" variant="ghost" onClick={() => setMode('resolve')}><CheckCircle2 aria-hidden /> حل شد</Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" loading={call.busy} onClick={() => call.run(`${url}/reopen`, 'POST', { expectedUpdatedAt: issue.updatedAt })}><RotateCcw aria-hidden /> بازگشایی</Button>
          )}
        </div>
      ) : null}
      {!mode && call.error ? <Alert tone="danger" className="mt-3" title="انجام نشد">{call.error}</Alert> : null}

      <Dialog
        open={mode === 'edit'}
        onClose={() => !call.busy && close()}
        title="ویرایش مورد"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={call.busy}>انصراف</Button>
            <Button loading={call.busy} onClick={async () => { if (await call.run(url, 'PUT', { ...d, title: d.title.trim(), description: d.description.trim(), expectedUpdatedAt: issue.updatedAt })) close(); }}>ذخیره</Button>
          </>
        }
      >
        <IssueFields d={d} set={(p) => setD((x) => ({ ...x, ...p }))} errors={call.fields} prefix={`ie-${issue.id.slice(0, 8)}`} />
        {call.error ? <Alert tone="danger" className="mt-3" title="ذخیره نشد">{call.error}</Alert> : null}
      </Dialog>
      <Dialog
        open={mode === 'resolve'}
        onClose={() => !call.busy && close()}
        title="این مورد حل شد؟"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={call.busy}>انصراف</Button>
            <Button loading={call.busy} disabled={resolution.trim().length < ISSUE_LIMITS.resolutionMin} onClick={async () => { if (await call.run(`${url}/resolve`, 'POST', { resolution: resolution.trim(), expectedUpdatedAt: issue.updatedAt })) close(); }}>ثبت حل شدن</Button>
          </>
        }
      >
        {openActions ? <Alert tone="warning" icon={<TriangleAlert aria-hidden />} title={`${n(openActions)} اقدام هنوز باز است`}>اقدام‌ها همان‌طور می‌مانند؛ اگر لازم نیست، آن‌ها را لغو کنید.</Alert> : null}
        <Field id={`ir-${issue.id.slice(0, 8)}`} label="نتیجه" required hint="چطور حل شد یا چرا دیگر مسئله نیست." error={call.fields.resolution} className="mt-3">
          <Textarea id={`ir-${issue.id.slice(0, 8)}`} rows={3} maxLength={ISSUE_LIMITS.resolutionMax} value={resolution} onChange={(e) => setResolution(e.target.value)} />
        </Field>
        {call.error ? <Alert tone="danger" className="mt-3" title="ثبت نشد">{call.error}</Alert> : null}
      </Dialog>
    </Card>
  );
}

/** Issues and corrective actions of one company (Coach §3.4 F, P-55). Internal to the coaching team. */
export function IssuesBoard({ view }: { view: CoachIssuesView }) {
  const [filter, setFilter] = useState<Filter>('open');
  const [adding, setAdding] = useState(false);
  const base = `/coach/monitoring/${view.companyId}/issues`;
  const counts = { open: view.issues.filter((i) => i.status === 'open').length, resolved: view.issues.filter((i) => i.status === 'resolved').length, all: view.issues.length };
  const shown = view.issues.filter((i) => filter === 'all' || i.status === filter);
  const LABELS: Record<Filter, string> = { open: 'باز', resolved: 'حل‌شده', all: 'همه' };
  return (
    <section aria-labelledby="issues-h" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="issues-h" className="text-lg font-semibold">مشکلات، ریسک‌ها و اقدام‌های اصلاحی</h2>
          <p className="text-sm text-muted">فقط تیم شتاب‌دهنده و مدیر می‌بینند؛ شرکت این بخش را نمی‌بیند.</p>
        </div>
        {view.editable ? <Button variant="accent" onClick={() => setAdding(true)}><Plus aria-hidden /> ثبت مشکل</Button> : null}
      </div>
      <div role="group" aria-label="وضعیت" className="flex gap-1.5">
        {(['open', 'resolved', 'all'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors', filter === k ? 'border-text-strong bg-text-strong text-surface' : 'border-border text-muted hover:bg-surface-2 hover:text-text-strong')}>
            {LABELS[k]} <span className="tabular text-xs opacity-80">{n(counts[k])}</span>
          </button>
        ))}
      </div>
      {shown.length ? (
        <div className="space-y-4">{shown.map((i) => <IssueCard key={`${i.id}-${i.updatedAt}`} issue={i} view={view} base={base} />)}</div>
      ) : (
        <Card>
          <StatePanel
            className="py-12"
            icon={<ShieldAlert aria-hidden />}
            title={filter === 'resolved' ? 'هنوز موردی حل نشده' : view.issues.length ? 'مورد بازی نیست' : 'هنوز مشکلی ثبت نشده'}
            description={view.editable ? 'مشکل اجرایی، تأخیر، مانع عملیاتی یا ریسکی که بر پیشرفت شرکت اثر دارد را ثبت کنید و برایش اقدام اصلاحی با مسئول و مهلت بگذارید.' : 'شرکت فارغ‌التحصیل شده است و این بخش فقط‌خواندنی است.'}
          />
        </Card>
      )}
      {adding ? <NewIssue view={view} base={base} onDone={() => setAdding(false)} /> : null}
    </section>
  );
}
