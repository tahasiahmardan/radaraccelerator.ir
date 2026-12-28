'use client';

import {
  EVENT_STATUS_LABELS,
  MENTORSHIP_LIMITS,
  MENTORSHIP_REPORT_FIELDS,
  zonedInstant,
  type EventConflictView,
  type MentorCard,
  type MentorshipReportView,
  type MentorshipRequestView,
  type MentorshipSessionView,
} from '@radar/contracts';
import { Alert, Avatar, Badge, Button, Card, Checkbox, Dialog, Field, Input, Select, Textarea } from '@radar/ui';
import { CalendarPlus, Check, ChevronLeft, ClipboardList, LoaderCircle, MapPin, Pencil, TriangleAlert, Video, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { DateInput, TimeField } from '@/components/calendar/event-form';
import { spanText, today, type CalendarSystem } from '@/components/calendar/dates';
import { eventHref, type CalendarKind } from '@/components/calendar/paths';
import { api, type ClientApiError } from '@/lib/client-api';
import { day, MentorshipStatusBadge, ProfileFacts } from './bits';
import { MENTORSHIP_API, type MentorshipKind } from './paths';

const CAL_KIND: Record<MentorshipKind, CalendarKind> = { company: 'company', mentor: 'mentor', coach: 'coach' };

/** One mentorship request, for the company, the mentor and the coach; what each may do comes from the API (P-49). */
export function RequestDetail({ kind, initial, cal, mentors = [], aside }: { kind: MentorshipKind; initial: MentorshipRequestView; cal: CalendarSystem; mentors?: MentorCard[]; aside?: ReactNode }) {
  const router = useRouter();
  const [r, setR] = useState(initial);
  const base = `${MENTORSHIP_API[kind]}/requests/${r.id}`;
  const update = (next: MentorshipRequestView) => {
    setR(next);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <MentorshipStatusBadge status={r.status} />
          {r.source === 'coach' ? <Badge tone="neutral">پیشنهاد کوچ</Badge> : null}
        </div>
        <h1 className="mt-2 text-2xl font-bold md:text-[28px]">{r.topic}</h1>
        <p className="mt-1 text-muted">{[kind === 'company' ? null : r.company.name, r.program.name, `ثبت ${day(r.createdAt)} توسط ${r.requestedBy.name}`].filter(Boolean).join('، ')}</p>
      </div>

      {r.status === 'rejected' ? (
        <Alert tone="danger" title={`این درخواست رد شد${r.decidedBy ? ` (${r.decidedBy.role}: ${r.decidedBy.name})` : ''}`}>
          <p className="text-sm leading-7">{r.rejectReason}</p>
        </Alert>
      ) : null}
      {r.status === 'approved' && r.decidedBy ? (
        <Alert tone="success" title="منتورینگ تأیید شد">
          <p className="text-sm">{`${r.decidedBy.role}: ${r.decidedBy.name}، ${day(r.decidedAt!)}`}</p>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 md:p-6">
            <h2 className="text-lg font-semibold">شرح نیاز</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-text">{r.need}</p>
            {r.recommendedBy && r.source === 'company' ? <p className="mt-3 text-[13px] text-muted">{`منتور را ${r.recommendedBy.name} پیشنهاد داد${r.recommendNote ? `: ${r.recommendNote}` : '.'}`}</p> : null}
            {r.source === 'coach' && r.recommendNote ? <p className="mt-3 text-[13px] text-muted">{`یادداشت کوچ: ${r.recommendNote}`}</p> : null}
          </Card>

          {r.canDecide ? <Decide base={base} r={r} onDone={update} /> : null}
          {r.canRecommend ? <Recommend base={base} r={r} mentors={mentors} onDone={update} /> : null}

          {r.status === 'approved' ? <Sessions kind={kind} base={base} r={r} cal={cal} onDone={update} /> : null}
        </div>

        <div className="min-w-0 space-y-6">
          {r.mentor ? (
            <Card className="p-5">
              <h2 className="text-lg font-semibold">منتور</h2>
              <div className="mt-3 flex items-center gap-3">
                <Avatar name={r.mentor.name} size={44} />
                <div className="min-w-0">
                  <div className="font-medium text-text-strong">{r.mentor.name}</div>
                  {r.mentorProfile ? <div className="text-[13px] text-muted">{r.mentorProfile.headline}</div> : null}
                </div>
              </div>
              {r.mentorProfile ? <div className="mt-3"><ProfileFacts p={r.mentorProfile} /></div> : null}
            </Card>
          ) : (
            <Card className="p-5">
              <h2 className="text-lg font-semibold">منتور</h2>
              <p className="mt-2 text-sm leading-7 text-muted">شرکت از کوچ‌ها خواسته منتور مناسبی پیشنهاد دهند.</p>
            </Card>
          )}
          {aside}
        </div>
      </div>
    </div>
  );
}

function Decide({ base, r, onDone }: { base: string; r: MentorshipRequestView; onDone: (v: MentorshipRequestView) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(decision: 'approve' | 'reject') {
    setBusy(true);
    setError('');
    setFieldError('');
    try {
      onDone(await api<MentorshipRequestView>(`${base}/decision`, { method: 'POST', body: { decision, reason, version: r.version } }));
      setOpen(false);
    } catch (x) {
      const e = x as ClientApiError;
      setFieldError(e.fields?.reason ?? '');
      setError(e.fields?.reason ? '' : e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="p-5 md:p-6">
      <h2 className="text-lg font-semibold">بررسی درخواست</h2>
      <p className="mt-1 text-sm leading-7 text-muted">{r.mentor ? 'با تأیید، منتورینگ فعال می‌شود و جلسه‌ها زمان‌بندی می‌شوند. اگر رد کنید، دلیل کوتاه آن را شرکت می‌بیند.' : 'این درخواست هنوز منتور ندارد؛ اول منتوری پیشنهاد دهید یا با دلیل ردش کنید.'}</p>
      {error && !open ? <Alert tone="danger" title={error} className="mt-3" /> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {r.mentor ? <Button variant="accent" onClick={() => void send('approve')} disabled={busy} aria-busy={busy}><Check aria-hidden /> تأیید منتورینگ</Button> : null}
        <Button variant="secondary" onClick={() => setOpen(true)} disabled={busy}><X aria-hidden /> رد درخواست</Button>
      </div>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title="رد درخواست منتورینگ"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
            <Button variant="destructive" onClick={() => void send('reject')} disabled={busy} aria-busy={busy}>رد درخواست</Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-muted">دلیل را کوتاه و روشن بنویسید؛ در صفحه‌ی درخواست به شرکت نشان داده می‌شود.</p>
        {error ? <Alert tone="danger" title={error} className="mt-3" /> : null}
        <Field id="reject-reason" label="دلیل رد" required error={fieldError} className="mt-3">
          <Textarea id="reject-reason" rows={3} value={reason} maxLength={MENTORSHIP_LIMITS.reasonMax} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Dialog>
    </Card>
  );
}

function Recommend({ base, r, mentors, onDone }: { base: string; r: MentorshipRequestView; mentors: MentorCard[]; onDone: (v: MentorshipRequestView) => void }) {
  const [mentorId, setMentorId] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    setErrors({});
    setError('');
    try {
      onDone(await api<MentorshipRequestView>(`${base}/recommend`, { method: 'POST', body: { mentorId, note, version: r.version } }));
    } catch (x) {
      const e = x as ClientApiError;
      setErrors(e.fields ?? {});
      if (!e.fields) setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="space-y-4 p-5 md:p-6">
      <div>
        <h2 className="text-lg font-semibold">پیشنهاد منتور</h2>
        <p className="mt-1 text-sm text-muted">منتوری که پیشنهاد می‌دهید روی درخواست ثبت می‌شود؛ سپس شما یا خود منتور آن را تأیید یا رد می‌کنید.</p>
      </div>
      {error ? <Alert tone="danger" title={error} /> : null}
      <Field id="rec-mentor" label="منتور" required error={errors.mentorId}>
        <Select id="rec-mentor" value={mentorId} onChange={(e) => setMentorId(e.target.value)}>
          <option value="">انتخاب کنید</option>
          {mentors.map((m) => <option key={m.id} value={m.id}>{m.profile ? `${m.name}، ${m.profile.headline}` : m.name}</option>)}
        </Select>
      </Field>
      <Field id="rec-note" label="یادداشت برای شرکت و منتور" optional error={errors.note}>
        <Textarea id="rec-note" rows={2} value={note} maxLength={MENTORSHIP_LIMITS.reasonMax} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Button variant="accent" onClick={() => void send()} disabled={busy || !mentorId} aria-busy={busy}>ثبت پیشنهاد</Button>
    </Card>
  );
}

function Sessions({ kind, base, r, cal, onDone }: { kind: MentorshipKind; base: string; r: MentorshipRequestView; cal: CalendarSystem; onDone: (v: MentorshipRequestView) => void }) {
  return (
    <Card className="min-w-0 p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold">جلسه‌ها و گزارش‌ها</h2>
          <p className="mt-0.5 text-sm text-muted">جلسه‌ها در تقویم یکپارچه ثبت می‌شوند؛ منتور بعد از هر جلسه گزارش آن را می‌نویسد.</p>
        </div>
      </div>
      {r.sessionsList.length ? (
        <ul className="divide-y divide-border">
          {r.sessionsList.map((s) => <SessionRow key={s.event.id} kind={kind} base={base} s={s} canReport={r.canReport} cal={cal} onDone={onDone} />)}
        </ul>
      ) : (
        <p className="px-5 py-6 text-sm text-muted">هنوز جلسه‌ای زمان‌بندی نشده است.</p>
      )}
      {r.canSchedule ? <Schedule kind={kind} base={base} r={r} cal={cal} onDone={onDone} /> : null}
    </Card>
  );
}

function SessionRow({ kind, base, s, canReport, cal, onDone }: { kind: MentorshipKind; base: string; s: MentorshipSessionView; canReport: boolean; cal: CalendarSystem; onDone: (v: MentorshipRequestView) => void }) {
  const [editing, setEditing] = useState(false);
  const e = s.event;
  const started = new Date(e.startsAt) <= new Date();
  const may = canReport && started && e.status !== 'cancelled';
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <Link href={eventHref(CAL_KIND[kind], e.id)} className="font-medium text-link hover:underline">{e.title}</Link>
          <p className="mt-0.5 text-[13px] text-muted">{spanText(e.startsAt, e.endsAt, cal)}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
            {e.meetingUrl ? <><Video className="size-3.5" aria-hidden />جلسه‌ی آنلاین</> : e.location ? <><MapPin className="size-3.5" aria-hidden />{e.location}</> : null}
          </p>
        </div>
        <Badge tone={e.status === 'cancelled' ? 'danger' : e.status === 'completed' ? 'success' : 'primary'} dot>{EVENT_STATUS_LABELS[e.status]}</Badge>
      </div>
      {s.report && !editing ? <ReportView report={s.report} onEdit={may ? () => setEditing(true) : undefined} /> : null}
      {!s.report && !editing ? (
        may ? (
          <Button variant="secondary" onClick={() => setEditing(true)}><ClipboardList aria-hidden /> نوشتن گزارش جلسه</Button>
        ) : (
          <p className="text-[13px] text-muted">{e.status === 'cancelled' ? 'این جلسه لغو شد.' : started ? 'گزارش این جلسه هنوز ثبت نشده است.' : 'گزارش بعد از برگزاری جلسه ثبت می‌شود.'}</p>
        )
      ) : null}
      {editing ? <ReportForm base={base} eventId={e.id} report={s.report} onCancel={() => setEditing(false)} onDone={(v) => { setEditing(false); onDone(v); }} /> : null}
    </li>
  );
}

function ReportView({ report, onEdit }: { report: MentorshipReportView; onEdit?: () => void }) {
  return (
    <div className="rounded-control border border-border bg-surface-2/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-text-strong">گزارش جلسه</div>
        <div className="flex items-center gap-2">
          {report.followUp ? <Badge tone={report.followUpDone ? 'success' : 'warning'} dot>{report.followUpDone ? 'پیگیری انجام شد' : 'پیگیری باز'}</Badge> : null}
          {onEdit ? <Button variant="ghost" size="sm" onClick={onEdit}><Pencil aria-hidden /> ویرایش</Button> : null}
        </div>
      </div>
      <dl className="mt-3 space-y-3">
        {MENTORSHIP_REPORT_FIELDS.filter((f) => report[f.key]).map((f) => (
          <div key={f.key}>
            <dt className="text-[13px] text-muted">{f.label}</dt>
            <dd className="mt-0.5 whitespace-pre-line text-sm leading-7 text-text">{report[f.key]}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">{`${report.author.name}، آخرین تغییر ${day(report.updatedAt)}`}</p>
    </div>
  );
}

function ReportForm({ base, eventId, report, onCancel, onDone }: { base: string; eventId: string; report: MentorshipReportView | null; onCancel: () => void; onDone: (v: MentorshipRequestView) => void }) {
  const [d, setD] = useState<Record<string, string>>(() => Object.fromEntries(MENTORSHIP_REPORT_FIELDS.map((f) => [f.key, report?.[f.key] ?? ''])));
  const [done, setDone] = useState(report?.followUpDone ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setErrors({});
    setError('');
    try {
      onDone(await api<MentorshipRequestView>(`${base}/sessions/${eventId}/report`, { method: 'PUT', body: { ...d, followUpDone: done, version: report?.version ?? null } }));
    } catch (x) {
      const e = x as ClientApiError;
      setErrors(e.fields ?? {});
      if (!e.fields) setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4 rounded-control border border-border p-4">
      <p className="text-[13px] text-muted">گزارش جلسه از ارزیابی‌های پذیرش جداست؛ شرکت و کوچ برنامه آن را می‌بینند.</p>
      {error ? <Alert tone="danger" title={error} /> : null}
      {MENTORSHIP_REPORT_FIELDS.map((f) => (
        <Field key={f.key} id={`rep-${eventId}-${f.key}`} label={f.label} required={f.required} optional={!f.required} error={errors[f.key]}>
          <Textarea id={`rep-${eventId}-${f.key}`} rows={3} value={d[f.key]} maxLength={MENTORSHIP_LIMITS.reportMax} onChange={(e) => setD((x) => ({ ...x, [f.key]: e.target.value }))} />
        </Field>
      ))}
      <Checkbox label="پیگیری‌ها انجام شده است" checked={done} onChange={(e) => setDone(e.target.checked)} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>انصراف</Button>
        <Button variant="accent" onClick={() => void save()} disabled={busy} aria-busy={busy}>{busy ? <LoaderCircle className="animate-spin" aria-hidden /> : null} ذخیره‌ی گزارش</Button>
      </div>
    </div>
  );
}

function Schedule({ kind, base, r, cal, onDone }: { kind: MentorshipKind; base: string; r: MentorshipRequestView; cal: CalendarSystem; onDone: (v: MentorshipRequestView) => void }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ title: `جلسه‌ی منتورینگ: ${r.topic}`.slice(0, 160), day: today(), start: '10:00', end: '11:00', location: '', meetingUrl: '', withCoach: kind === 'coach' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [conflicts, setConflicts] = useState<EventConflictView[] | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof d>) => {
    setD((x) => ({ ...x, ...p }));
    setConflicts(null);
  };
  async function save(acknowledgeConflicts = false) {
    setBusy(true);
    setErrors({});
    setError('');
    try {
      const body = { title: d.title, startsAt: zonedInstant(d.day, d.start, 'Asia/Tehran').toISOString(), endsAt: zonedInstant(d.day, d.end, 'Asia/Tehran').toISOString(), location: d.location, meetingUrl: d.meetingUrl, withCoach: d.withCoach, acknowledgeConflicts };
      onDone(await api<MentorshipRequestView>(`${base}/sessions`, { method: 'POST', body }));
      setOpen(false);
      setConflicts(null);
    } catch (x) {
      const e = x as ClientApiError;
      const b = e.body as { code?: string; conflicts?: EventConflictView[] } | undefined;
      if (b?.code === 'conflict' && b.conflicts) setConflicts(b.conflicts);
      else {
        setErrors(e.fields ?? {});
        if (!e.fields) setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }
  if (!open) {
    return (
      <div className="border-t border-border px-5 py-4">
        <Button variant="accent" onClick={() => setOpen(true)}><CalendarPlus aria-hidden /> زمان‌بندی جلسه</Button>
      </div>
    );
  }
  return (
    <div className="space-y-4 border-t border-border px-5 py-5">
      <h3 className="font-semibold">جلسه‌ی تازه</h3>
      {error ? <Alert tone="danger" title={error} /> : null}
      <Field id="ses-title" label="عنوان جلسه" required error={errors.title}>
        <Input id="ses-title" value={d.title} maxLength={160} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field id="ses-day" label="تاریخ" required error={errors.startsAt}>
        <DateInput id="ses-day" value={d.day} cal={cal} label="تاریخ" onChange={(v) => set({ day: v })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ses-start" label="ساعت شروع" required>
          <TimeField id="ses-start" label="شروع" value={d.start} onChange={(v) => set({ start: v })} />
        </Field>
        <Field id="ses-end" label="ساعت پایان" required error={errors.endsAt}>
          <TimeField id="ses-end" label="پایان" value={d.end} onChange={(v) => set({ end: v })} />
        </Field>
      </div>
      <p className="text-[13px] text-muted">{`به وقت تهران: ${spanText(zonedInstant(d.day, d.start, 'Asia/Tehran').toISOString(), zonedInstant(d.day, d.end, 'Asia/Tehran').toISOString(), cal)}`}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ses-location" label="مکان" optional error={errors.location}>
          <Input id="ses-location" value={d.location} maxLength={300} onChange={(e) => set({ location: e.target.value })} />
        </Field>
        <Field id="ses-url" label="نشانی جلسه‌ی آنلاین" optional error={errors.meetingUrl}>
          <Input id="ses-url" dir="ltr" placeholder="https://" value={d.meetingUrl} maxLength={500} onChange={(e) => set({ meetingUrl: e.target.value })} />
        </Field>
      </div>
      <Checkbox label="کوچ‌های برنامه هم در جلسه باشند" checked={d.withCoach} onChange={(e) => set({ withCoach: e.target.checked })} />
      {conflicts ? (
        <Alert tone="warning" icon={<TriangleAlert aria-hidden />} title="این زمان با رویدادهای دیگر هم‌پوشانی دارد">
          <ul className="mt-1 space-y-1 text-sm">
            {conflicts.map((c, i) => <li key={`${c.id}-${i}`}>{`${c.title}، ${spanText(c.startsAt, c.endsAt, cal)}`}</li>)}
          </ul>
          <Button variant="secondary" className="mt-3" onClick={() => void save(true)} disabled={busy}>ثبت با وجود هم‌پوشانی</Button>
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
        <Button variant="accent" onClick={() => void save()} disabled={busy} aria-busy={busy}>{busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <ChevronLeft aria-hidden />} ثبت جلسه در تقویم</Button>
      </div>
    </div>
  );
}
