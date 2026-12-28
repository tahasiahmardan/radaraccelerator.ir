'use client';

import {
  MEETING_ACTION_OWNER_LABELS,
  MEETING_ACTION_STATUS_LABELS,
  MEETING_RECORD_LIMITS,
  type MeetingAction,
  type MeetingActionOwner,
  type MeetingRecordState,
} from '@radar/contracts';
import { Alert, Badge, Button, buttonVariants, Card, Checkbox, cn, Field, Input, Select, Textarea } from '@radar/ui';
import { CheckCircle2, Circle, ClipboardList, LoaderCircle, Lock, Pencil, Plus, Save, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, formatJalaliDateTime } from '@/lib/format';
import { CALENDAR_API, eventHref, recordEditHref, type CalendarKind } from './paths';

const ACTION_TONE = { open: 'primary', done: 'success', cancelled: 'neutral' } as const;
export const dueText = (ymd: string) => formatJalaliDate(new Date(`${ymd}T12:00:00Z`), { dateStyle: 'medium' });

/** One agreed action with its owner, deadline and (where allowed) a done toggle. */
export function ActionItem({ a, onToggle, busy, context }: { a: MeetingAction; onToggle?: (done: boolean) => void; busy?: boolean; context?: React.ReactNode }) {
  const done = a.status === 'done';
  return (
    <li className="flex items-start gap-3 py-3">
      {a.canToggle && onToggle ? (
        <button type="button" disabled={busy} onClick={() => onToggle(!done)} aria-pressed={done} aria-label={done ? `برگرداندن «${a.title}» به باز` : `علامت انجام‌شده برای «${a.title}»`} className="-m-2.5 grid size-11 shrink-0 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-text disabled:opacity-60">
          {done ? <CheckCircle2 className="size-5 text-success" aria-hidden /> : <Circle className="size-5" aria-hidden />}
        </button>
      ) : (
        <span className="mt-0.5 shrink-0 text-muted" aria-hidden>{done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className={cn('font-medium leading-7 text-text-strong', a.status !== 'open' && 'text-muted', a.status === 'cancelled' && 'line-through')}>{a.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
          <span>مسئول: {MEETING_ACTION_OWNER_LABELS[a.owner]}{a.ownerUser ? `، ${a.ownerUser.name}` : ''}</span>
          {a.dueOn ? <span className={cn(a.overdue && 'font-medium text-danger')}>مهلت: {dueText(a.dueOn)}{a.overdue ? '، گذشته' : ''}</span> : null}
          {done && a.doneAt ? <span>انجام شد {formatJalaliDateTime(new Date(a.doneAt))}{a.doneBy ? `، ${a.doneBy}` : ''}</span> : null}
          {a.status === 'cancelled' ? <Badge tone={ACTION_TONE.cancelled}>{MEETING_ACTION_STATUS_LABELS.cancelled}</Badge> : null}
        </div>
        {context}
      </div>
    </li>
  );
}

/** The record on the meeting page: summary, decisions, actions; for writers, the way to write or edit it. */
export function MeetingRecordCard({ kind, eventId, initial }: { kind: CalendarKind; eventId: string; initial: MeetingRecordState }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const r = s.record;
  const company = kind === 'company';

  async function toggle(id: string, done: boolean) {
    setBusy(true);
    setError('');
    try {
      setS(await api<MeetingRecordState>(`${CALENDAR_API[kind]}/events/${eventId}/record/actions/${id}`, { method: 'POST', body: { done } }));
      router.refresh();
    } catch (x) {
      setError((x as ClientApiError).message);
    } finally {
      setBusy(false);
    }
  }

  if (!r) {
    if (company) return null;
    return (
      <Card className="p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardList className="size-5 text-muted" aria-hidden /> صورت‌جلسه</h2>
        {s.canRecord ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm leading-7 text-muted">هنوز صورت‌جلسه‌ای ثبت نشده است. خلاصه، تصمیم‌ها و اقدام‌های توافق‌شده را بنویسید تا پیگیری شوند.</p>
            <Link href={recordEditHref(kind, eventId)} className={buttonVariants({ variant: 'accent' })}><Pencil aria-hidden /> نوشتن صورت‌جلسه</Link>
          </div>
        ) : (
          <p className="mt-2 text-sm leading-7 text-muted">{s.blocked ?? 'صورت‌جلسه‌ای ثبت نشده است.'}</p>
        )}
      </Card>
    );
  }

  return (
    <Card className="p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardList className="size-5 text-muted" aria-hidden /> صورت‌جلسه</h2>
          <p className="mt-1 text-[13px] text-muted">
            {company ? 'ثبت تیم شتاب‌دهنده' : `نوشته‌ی ${r.author}`}، {formatJalaliDateTime(new Date(r.createdAt))}
            {r.updatedAt !== r.createdAt ? `، آخرین تغییر ${formatJalaliDateTime(new Date(r.updatedAt))}${company ? '' : ` (${r.updatedBy})`}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!company ? (r.shared ? <Badge tone="success" dot>با شرکت به اشتراک گذاشته شد</Badge> : <Badge tone="warning" dot>پیش‌نویس، شرکت نمی‌بیند</Badge>) : null}
          {s.canRecord ? <Link href={recordEditHref(kind, eventId)} className={buttonVariants({ variant: 'secondary' })}><Pencil aria-hidden /> ویرایش</Link> : null}
        </div>
      </div>
      <div className="mt-5 space-y-5">
        <section>
          <h3 className="text-[15px] font-semibold">خلاصه و صورت‌جلسه</h3>
          <p className="mt-1.5 whitespace-pre-line leading-8">{r.summary}</p>
        </section>
        {r.decisions ? (
          <section>
            <h3 className="text-[15px] font-semibold">تصمیم‌ها و نتیجه‌ها</h3>
            <p className="mt-1.5 whitespace-pre-line leading-8">{r.decisions}</p>
          </section>
        ) : null}
        {r.internalNotes ? (
          <section className="rounded-control bg-surface-2 p-4">
            <h3 className="flex items-center gap-1.5 text-[15px] font-semibold"><Lock className="size-4 text-muted" aria-hidden /> یادداشت داخلی</h3>
            <p className="mt-1 whitespace-pre-line text-sm leading-7">{r.internalNotes}</p>
            <p className="mt-2 text-[12px] text-muted">شرکت این یادداشت را نمی‌بیند.</p>
          </section>
        ) : null}
        <section>
          <h3 className="text-[15px] font-semibold">اقدام‌های توافق‌شده</h3>
          {error ? <Alert tone="danger" title={error} className="mt-2" /> : null}
          {r.actions.length ? (
            <ul className="mt-1 divide-y divide-border">{r.actions.map((a) => <ActionItem key={a.id} a={a} busy={busy} onToggle={(d) => void toggle(a.id, d)} />)}</ul>
          ) : (
            <p className="mt-1.5 text-sm text-muted">اقدامی ثبت نشده است.</p>
          )}
        </section>
      </div>
    </Card>
  );
}

type Row = { key: string; id: string | null; title: string; owner: MeetingActionOwner; ownerUserId: string; dueOn: string };
let seq = 0;
const blank = (): Row => ({ key: `n${++seq}`, id: null, title: '', owner: 'company', ownerUserId: '', dueOn: '' });

/** Writing or editing the record; actions removed after sharing stay as cancelled (P-52). */
export function MeetingRecordEditor({ kind, eventId, initial }: { kind: CalendarKind; eventId: string; initial: MeetingRecordState }) {
  const router = useRouter();
  const r = initial.record;
  const [summary, setSummary] = useState(r?.summary ?? '');
  const [decisions, setDecisions] = useState(r?.decisions ?? '');
  const [notes, setNotes] = useState(r?.internalNotes ?? '');
  const [rows, setRows] = useState<Row[]>(() =>
    (r?.actions ?? []).filter((a) => a.status !== 'cancelled').map((a) => ({ key: a.id, id: a.id, title: a.title, owner: a.owner, ownerUserId: a.ownerUser?.id ?? '', dueOn: a.dueOn ?? '' })),
  );
  const [share, setShare] = useState(r?.shared ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const patch = (i: number, p: Partial<Row>) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function save() {
    setBusy(true);
    setErrors({});
    setError('');
    try {
      await api<MeetingRecordState>(`${CALENDAR_API[kind]}/events/${eventId}/record`, {
        method: 'PUT',
        body: { summary, decisions, internalNotes: notes, share, version: r?.version ?? null, actions: rows.map((x) => ({ id: x.id, title: x.title, owner: x.owner, ownerUserId: x.ownerUserId || null, dueOn: x.dueOn || null })) },
      });
      router.push(eventHref(kind, eventId));
      router.refresh();
    } catch (x) {
      const e = x as ClientApiError;
      setErrors(e.fields ?? {});
      setError(e.fields ? 'چند مورد را اصلاح کنید.' : e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      {error ? <Alert tone="danger" title={error} /> : null}
      <Card className="space-y-5 p-5 md:p-6">
        <Field id="mr-summary" label="خلاصه و صورت‌جلسه" required error={errors.summary} hint="موضوع‌هایی که بررسی شد و آن‌چه گفته شد؛ شرکت این بخش را می‌بیند.">
          <Textarea id="mr-summary" rows={7} value={summary} maxLength={MEETING_RECORD_LIMITS.summaryMax} onChange={(e) => setSummary(e.target.value)} />
        </Field>
        <Field id="mr-decisions" label="تصمیم‌ها و نتیجه‌ها" optional error={errors.decisions}>
          <Textarea id="mr-decisions" rows={4} value={decisions} maxLength={MEETING_RECORD_LIMITS.decisionsMax} onChange={(e) => setDecisions(e.target.value)} />
        </Field>
        <Field id="mr-notes" label="یادداشت داخلی" optional error={errors.internalNotes} hint="فقط تیم شتاب‌دهنده می‌بیند؛ به شرکت نشان داده نمی‌شود.">
          <Textarea id="mr-notes" rows={3} value={notes} maxLength={MEETING_RECORD_LIMITS.notesMax} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      <Card className="space-y-4 p-5 md:p-6">
        <div>
          <h2 className="text-lg font-semibold">اقدام‌های توافق‌شده</h2>
          <p className="mt-1 text-sm leading-7 text-muted">هر اقدام یک مسئول (شرکت یا تیم شتاب‌دهنده) و در صورت نیاز مهلت دارد. شرکت اقدام‌های خودش را انجام‌شده علامت می‌زند.</p>
        </div>
        {errors.actions ? <p className="text-[13px] text-danger">{errors.actions}</p> : null}
        <ol className="space-y-4">
          {rows.map((x, i) => {
            const people = initial.owners[x.owner];
            const fe = (f: string) => errors[`actions.${i}.${f}`];
            return (
              <li key={x.key} className="rounded-card border border-border p-4">
                <div className="flex items-start gap-2">
                  <Field id={`mr-a${i}-title`} label={`اقدام ${(i + 1).toLocaleString('fa-IR')}`} required error={fe('title')} className="min-w-0 flex-1">
                    <Input id={`mr-a${i}-title`} value={x.title} maxLength={MEETING_RECORD_LIMITS.actionTitleMax} onChange={(e) => patch(i, { title: e.target.value })} />
                  </Field>
                  <Button variant="ghost" className="mt-7 size-11 shrink-0 px-0" aria-label={`حذف اقدام ${(i + 1).toLocaleString('fa-IR')}`} onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))}><Trash2 aria-hidden /></Button>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_1.4fr]">
                  <Field id={`mr-a${i}-owner`} label="مسئول" required error={fe('owner')}>
                    <Select id={`mr-a${i}-owner`} value={x.owner} onChange={(e) => patch(i, { owner: e.target.value as MeetingActionOwner, ownerUserId: '' })}>
                      <option value="company">{MEETING_ACTION_OWNER_LABELS.company}</option>
                      <option value="team">{MEETING_ACTION_OWNER_LABELS.team}</option>
                    </Select>
                  </Field>
                  <Field id={`mr-a${i}-person`} label="فرد" optional error={fe('ownerUserId')}>
                    <Select id={`mr-a${i}-person`} value={x.ownerUserId} onChange={(e) => patch(i, { ownerUserId: e.target.value })}>
                      <option value="">{x.owner === 'company' ? 'کل شرکت' : 'کل تیم'}</option>
                      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                  </Field>
                  <div className="min-w-0 space-y-1.5">
                    <label id={`mr-a${i}-due-label`} htmlFor={`mr-a${i}-due`} className="block text-sm font-medium text-text-strong">مهلت <span className="font-normal text-muted">(اختیاری)</span></label>
                    <JalaliDateField id={`mr-a${i}-due`} label={`مهلت اقدام ${(i + 1).toLocaleString('fa-IR')}`} value={x.dueOn} onChange={(v) => patch(i, { dueOn: v })} invalid={!!fe('dueOn')} />
                    {fe('dueOn') ? <p className="text-[13px] text-danger">{fe('dueOn')}</p> : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        {rows.length < MEETING_RECORD_LIMITS.actionsMax ? (
          <Button variant="secondary" onClick={() => setRows((xs) => [...xs, blank()])}><Plus aria-hidden /> افزودن اقدام</Button>
        ) : null}
        {r?.shared && (r.actions.some((a) => a.status !== 'cancelled' && !rows.some((x) => x.id === a.id))) ? (
          <Alert tone="info" title="اقدام حذف‌شده لغو می‌شود">شرکت این صورت‌جلسه را دیده است؛ اقدام‌هایی که حذف می‌کنید با وضعیت «لغو شد» در سابقه می‌مانند.</Alert>
        ) : null}
      </Card>

      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
        {r?.shared ? (
          <p className="text-sm leading-7 text-muted">این صورت‌جلسه با شرکت به اشتراک گذاشته شده است؛ تغییرها را شرکت هم می‌بیند و همه در سابقه ثبت می‌شوند.</p>
        ) : (
          <Checkbox id="mr-share" checked={share} onChange={(e) => setShare(e.target.checked)} label="با شرکت به اشتراک گذاشته شود (بعد از اشتراک، پس گرفته نمی‌شود)" />
        )}
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href={eventHref(kind, eventId)} className={buttonVariants({ variant: 'ghost' })}>انصراف</Link>
          <Button variant="accent" disabled={busy} aria-busy={busy} onClick={() => void save()}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : share && !r?.shared ? <Send aria-hidden /> : <Save aria-hidden />}
            {share && !r?.shared ? 'ذخیره و اشتراک' : 'ذخیره‌ی صورت‌جلسه'}
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** Open actions across meetings, each linked to its meeting; toggles where the viewer may. */
export function ActionList({ kind, actions, showCompany }: { kind: CalendarKind; actions: import('@radar/contracts').MeetingActionRow[]; showCompany: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function toggle(eventId: string, id: string, done: boolean) {
    setBusy(id);
    setError('');
    try {
      await api(`${CALENDAR_API[kind]}/events/${eventId}/record/actions/${id}`, { method: 'POST', body: { done } });
      router.refresh();
    } catch (x) {
      setError((x as ClientApiError).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      {error ? <Alert tone="danger" title={error} className="mb-2" /> : null}
      <ul className="divide-y divide-border">
        {actions.map((a) => (
          <ActionItem
            key={a.id}
            a={a}
            busy={busy === a.id}
            onToggle={(d) => void toggle(a.event.id, a.id, d)}
            context={
              <Link href={eventHref(kind, a.event.id)} className="mt-1 inline-block text-[13px] text-link hover:underline">
                {a.event.title}، {formatJalaliDate(new Date(a.event.startsAt), { dateStyle: 'medium' })}{showCompany && a.company ? `، ${a.company.name}` : ''}
              </Link>
            }
          />
        ))}
      </ul>
    </>
  );
}
