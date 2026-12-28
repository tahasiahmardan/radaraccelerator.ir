'use client';

import { CALENDAR_LIMITS, DEFAULT_TIMEZONE, EVENT_CHANGE_LABELS, EVENT_STATUS_LABELS, TIMEZONE_LABELS, type CalendarEventDetail } from '@radar/contracts';
import { Alert, Badge, Button, buttonVariants, Card, Dialog, Field, Textarea } from '@radar/ui';
import { CalendarCheck2, CalendarX2, Clock3, ExternalLink, History, MapPin, Pencil, TriangleAlert, Users, Video } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDateTime } from '@/lib/format';
import { TONE_DOT } from './tones';
import { spanText, type CalendarSystem } from './dates';
import { CALENDAR_API, editEventHref, eventHref, type CalendarKind } from './paths';

const STATUS_TONE = { scheduled: 'primary', completed: 'success', cancelled: 'danger' } as const;

/** One event: when, where, who, conflicts and the full history of changes (calendar spec §5, §9, §11). */
export function EventDetail({ kind, event, cal }: { kind: CalendarKind; event: CalendarEventDetail; cal: CalendarSystem }) {
  const router = useRouter();
  const [e, setE] = useState(event);
  const [dialog, setDialog] = useState<'cancel' | 'complete' | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);
  const started = new Date(e.startsAt) <= new Date();

  async function act(what: 'cancel' | 'complete') {
    setBusy(true);
    setError('');
    setFieldError('');
    try {
      const next = await api<CalendarEventDetail>(`${CALENDAR_API[kind]}/events/${e.id}/${what}`, { method: 'POST', body: what === 'cancel' ? { reason, version: e.version } : { version: e.version } });
      setE(next);
      setDialog(null);
      router.refresh();
    } catch (x) {
      const err = x as ClientApiError;
      setFieldError(err.fields?.reason ?? '');
      setError(err.fields?.reason ? '' : err.message);
    } finally {
      setBusy(false);
    }
  }

  const tzNote = e.timezone !== DEFAULT_TIMEZONE ? `به وقت ${TIMEZONE_LABELS[e.timezone]}: ${spanText(e.startsAt, e.endsAt, cal, e.timezone)}` : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral"><span className={`size-2 rounded-full ${TONE_DOT[e.type.tone]}`} aria-hidden />{e.type.label}</Badge>
            <Badge tone={STATUS_TONE[e.status]} dot>{EVENT_STATUS_LABELS[e.status]}</Badge>
            {e.rescheduled ? <Badge tone="neutral">زمان تغییر کرده</Badge> : null}
            {e.conflict ? <Badge tone="warning"><TriangleAlert className="size-3.5" aria-hidden /> هم‌پوشانی</Badge> : null}
          </div>
          <h1 className={`mt-2 text-2xl font-bold md:text-[28px] ${e.status === 'cancelled' ? 'text-muted line-through' : ''}`}>{e.title}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-muted"><Clock3 className="size-4 shrink-0" aria-hidden />{spanText(e.startsAt, e.endsAt, cal)}</p>
          {tzNote ? <p className="mt-0.5 text-[13px] text-muted">{tzNote}</p> : null}
        </div>
        {e.canManage ? (
          <div className="flex flex-wrap gap-2">
            <Link href={editEventHref(kind, e.id)} className={buttonVariants({ variant: 'secondary' })}><Pencil aria-hidden /> ویرایش یا تغییر زمان</Link>
            {started ? <Button variant="secondary" onClick={() => setDialog('complete')}><CalendarCheck2 aria-hidden /> برگزار شد</Button> : null}
            <Button variant="destructive" onClick={() => { setReason(''); setDialog('cancel'); }}><CalendarX2 aria-hidden /> لغو رویداد</Button>
          </div>
        ) : e.status === 'scheduled' ? (
          <p className="max-w-xs text-[13px] leading-6 text-muted">فقط برگزارکننده، مسئول رویداد یا مدیر می‌تواند آن را تغییر دهد.</p>
        ) : null}
      </div>

      {e.coverFileId ? <img src={`/api${CALENDAR_API[kind]}/events/${e.id}/cover?v=${e.coverFileId}`} alt="" className="aspect-video w-full max-w-2xl rounded-card border border-border object-cover" /> : null}
      {e.status === 'cancelled' ? <Alert tone="danger" title="این رویداد لغو شده است">{e.cancelReason ? `دلیل: ${e.cancelReason}` : null}</Alert> : null}
      {e.conflicts.length ? (
        <Alert tone="warning" icon={<TriangleAlert aria-hidden />} title={`با ${e.conflicts.length.toLocaleString('fa-IR')} رویداد دیگر هم‌پوشانی دارد`}>
          <ul className="mt-1 space-y-1.5 text-sm">
            {e.conflicts.map((c, i) => (
              <li key={`${c.id}-${i}`}>
                {c.id ? <Link href={eventHref(kind, c.id)} className="font-medium text-link hover:underline">{c.title}</Link> : <span className="font-medium text-text-strong">{c.title}</span>}
                <span className="block text-[13px] text-muted">{spanText(c.startsAt, c.endsAt, cal)}{c.shared.length ? `، مشترک: ${c.shared.join('، ')}` : ''}</span>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card className="min-w-0 p-5 md:p-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Info label="برنامه">{e.program?.name ?? 'رویداد عمومی پلتفرم'}</Info>
            <Info label="شرکت">{e.company?.name ?? '—'}</Info>
            <Info label="مکان" icon={<MapPin aria-hidden />}>{e.location || '—'}</Info>
            <Info label="جلسه‌ی آنلاین" icon={<Video aria-hidden />}>
              {e.meetingUrl ? <a href={e.meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-link hover:underline" dir="ltr">{e.meetingUrl}<ExternalLink className="size-3.5 shrink-0" aria-hidden /></a> : '—'}
            </Info>
            <Info label="برگزارکننده">{e.organizer.name}</Info>
            <Info label="مسئول">{e.responsible?.name ?? '—'}</Info>
            {e.relatedLabel ? <Info label="مورد مرتبط">{e.relatedLabel}</Info> : null}
          </dl>
          {e.description ? (
            <div className="mt-6 border-t border-border pt-5">
              <h2 className="text-[15px] font-semibold">شرح</h2>
              <p className="mt-2 whitespace-pre-line leading-8 text-text">{e.description}</p>
            </div>
          ) : null}
          {e.notes ? (
            <div className="mt-6 rounded-control bg-surface-2 p-4">
              <h2 className="text-[15px] font-semibold">یادداشت داخلی</h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-7 text-text">{e.notes}</p>
              <p className="mt-2 text-[12px] text-muted">شرکت‌ها این یادداشت را نمی‌بینند.</p>
            </div>
          ) : null}
        </Card>

        <div className="min-w-0 space-y-6">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5 text-muted" aria-hidden /> شرکت‌کنندگان</h2>
            {e.participants.people.length ? (
              <ul className="mt-3 space-y-2">
                {e.participants.people.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-text-strong">{p.name}</span>
                    <span className="text-[13px] text-muted">{p.role}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">کسی جداگانه دعوت نشده است.</p>
            )}
            {e.participants.companies.length ? (
              <div className="mt-4 border-t border-border pt-3">
                <h3 className="text-[13px] font-medium text-muted">تیم شرکت‌های دعوت‌شده</h3>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">{e.participants.companies.map((c) => <li key={c.id}><Badge tone="neutral">{c.name}</Badge></li>)}</ul>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><History className="size-5 text-muted" aria-hidden /> سابقه‌ی رویداد</h2>
            <ol className="mt-3 space-y-4">
              {e.history.map((h, i) => (
                <li key={i} className="border-s-2 border-border ps-3">
                  <div className="text-sm font-medium text-text-strong">{EVENT_CHANGE_LABELS[h.kind]}</div>
                  <div className="text-[13px] text-muted">{formatJalaliDateTime(new Date(h.at))}، {h.by}</div>
                  {h.reason ? <div className="mt-1 text-[13px]">دلیل: {h.reason}</div> : null}
                  {h.details.length ? (
                    <ul className="mt-1 space-y-1 text-[13px] text-muted">
                      {h.details.map((x, j) => (
                        <li key={j}>
                          <span className="font-medium text-text">{x.label}:</span>{' '}
                          {x.time ? `${spanText(...(x.before.split('|') as [string, string]), cal)} ← ${spanText(...(x.after.split('|') as [string, string]), cal)}` : `${x.before} ← ${x.after}`}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Dialog
        open={dialog === 'cancel'}
        onClose={() => !busy && setDialog(null)}
        title="لغو رویداد"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)} disabled={busy}>انصراف</Button>
            <Button variant="destructive" onClick={() => void act('cancel')} disabled={busy} aria-busy={busy}>لغو رویداد</Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-muted">رویداد لغوشده با دلیلش در تقویم و سابقه می‌ماند و دیگر تغییر نمی‌کند.</p>
        {error ? <Alert tone="danger" title={error} className="mt-3" /> : null}
        <Field id="cancel-reason" label="دلیل لغو" required error={fieldError} className="mt-3">
          <Textarea id="cancel-reason" rows={3} value={reason} maxLength={CALENDAR_LIMITS.reasonMax} onChange={(x) => setReason(x.target.value)} />
        </Field>
      </Dialog>
      <Dialog
        open={dialog === 'complete'}
        onClose={() => !busy && setDialog(null)}
        title="ثبت برگزاری"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)} disabled={busy}>انصراف</Button>
            <Button variant="accent" onClick={() => void act('complete')} disabled={busy} aria-busy={busy}>برگزار شد</Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-muted">رویداد «{e.title}» برگزارشده ثبت می‌شود و دیگر تغییر نمی‌کند.</p>
        {error ? <Alert tone="danger" title={error} className="mt-3" /> : null}
      </Dialog>
    </div>
  );
}

function Info({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[13px] text-muted [&_svg]:size-3.5">{icon}{label}</dt>
      <dd className="mt-0.5 font-medium text-text-strong">{children}</dd>
    </div>
  );
}
