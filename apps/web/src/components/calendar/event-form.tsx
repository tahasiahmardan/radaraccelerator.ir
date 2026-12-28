'use client';

import { CALENDAR_LIMITS, DEFAULT_TIMEZONE, TIMEZONE_LABELS, TIMEZONES, zonedInstant, type CalendarEventDetail, type EventConflictView, type EventFormOptions, type TimeZone } from '@radar/contracts';
import { Alert, Button, Card, Checkbox, Field, Input, Select, Textarea } from '@radar/ui';
import { LoaderCircle, Save, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { FeaturedImageField, uploadFeaturedImage, type FeaturedImageSelection } from '@/components/admin/featured-image-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';
import { addDays, isYmd, partsOf, spanText, today, type CalendarSystem } from './dates';
import { CALENDAR_API, eventHref, type CalendarKind } from './paths';

type Draft = {
  title: string;
  typeId: string;
  day: string;
  endDay: string;
  multiDay: boolean;
  start: string;
  end: string;
  timezone: TimeZone;
  programId: string;
  companyId: string;
  companyIds: string[];
  responsibleId: string;
  participantIds: string[];
  location: string;
  meetingUrl: string;
  relatedLabel: string;
  description: string;
  notes: string;
  reason: string;
};

function fromEvent(e: CalendarEventDetail): Draft {
  const s = partsOf(e.startsAt, e.timezone);
  const en = partsOf(e.endsAt, e.timezone);
  return {
    title: e.title,
    typeId: e.typeId,
    day: s.ymd,
    endDay: en.ymd,
    multiDay: s.ymd !== en.ymd,
    start: s.hm,
    end: en.hm,
    timezone: e.timezone,
    programId: e.program?.id ?? '',
    companyId: e.company?.id ?? '',
    companyIds: e.companyIds,
    responsibleId: e.responsible?.id ?? '',
    participantIds: e.participantIds,
    location: e.location,
    meetingUrl: e.meetingUrl ?? '',
    relatedLabel: e.relatedLabel,
    description: e.description,
    notes: e.notes,
    reason: '',
  };
}

/**
 * Create or edit an event (calendar spec §5, §8, §9). Times are entered as wall-clock time in the event's zone;
 * the same instant shows in Jalali or Gregorian. An overlap is a warning the user can knowingly override.
 */
export function EventForm({ kind, options, event, cal, defaultDay, me }: { kind: CalendarKind; options: EventFormOptions; event?: CalendarEventDetail; cal: CalendarSystem; defaultDay?: string; me: string }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(() =>
    event
      ? fromEvent(event)
      : {
          title: '',
          typeId: '',
          day: isYmd(defaultDay) ? defaultDay : today(),
          endDay: isYmd(defaultDay) ? defaultDay : today(),
          multiDay: false,
          start: '10:00',
          end: '11:00',
          timezone: DEFAULT_TIMEZONE,
          programId: options.programs.length === 1 && options.programRequired ? options.programs[0]!.id : '',
          companyId: kind === 'company' && options.companies.length === 1 ? options.companies[0]!.id : '',
          companyIds: [],
          responsibleId: options.people.some((p) => p.id === me && !p.companyId) ? me : '',
          participantIds: [],
          location: '',
          meetingUrl: '',
          relatedLabel: '',
          description: '',
          notes: '',
          reason: '',
        },
  );
  /** A company plans only its own events: no other companies, no responsible person, no internal notes (P-48). */
  const own = kind === 'company';
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [conflicts, setConflicts] = useState<EventConflictView[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [cover, setCover] = useState<FeaturedImageSelection>(undefined);
  const classCover = kind === 'admin' && options.types.some((t) => t.id === d.typeId && t.key === 'class');
  const set = (p: Partial<Draft>) => {
    setD((x) => ({ ...x, ...p }));
    setConflicts(null);
  };

  const inProgram = (programIds: string[]) => !d.programId || programIds.includes(d.programId);
  const companies = options.companies.filter((c) => inProgram(c.programIds));
  const invited = new Set([d.companyId, ...d.companyIds].filter(Boolean));
  const staff = options.people.filter((p) => !p.companyId && (p.programIds.length === 0 || inProgram(p.programIds)));
  const members = options.people.filter((p) => p.companyId && invited.has(p.companyId));
  const companyName = useMemo(() => new Map(options.companies.map((c) => [c.id, c.name])), [options.companies]);

  const startsAt = d.day && d.start ? zonedInstant(d.day, d.start, d.timezone).toISOString() : '';
  const endsAt = (d.multiDay ? d.endDay : d.day) && d.end ? zonedInstant(d.multiDay ? d.endDay : d.day, d.end, d.timezone).toISOString() : '';
  const moved = !!event && (startsAt !== new Date(event.startsAt).toISOString() || endsAt !== new Date(event.endsAt).toISOString());

  function changeProgram(programId: string) {
    const ok = (ids: string[]) => !programId || ids.includes(programId);
    const keepCompany = options.companies.find((c) => c.id === d.companyId && ok(c.programIds));
    const keepCompanies = d.companyIds.filter((id) => options.companies.some((c) => c.id === id && ok(c.programIds)));
    const live = new Set([keepCompany?.id, ...keepCompanies].filter(Boolean));
    set({
      programId,
      companyId: keepCompany?.id ?? '',
      companyIds: keepCompanies,
      participantIds: d.participantIds.filter((id) => {
        const p = options.people.find((x) => x.id === id);
        return p && (p.companyId ? live.has(p.companyId) : p.programIds.length === 0 || ok(p.programIds));
      }),
      responsibleId: (() => {
        const p = options.people.find((x) => x.id === d.responsibleId);
        return p && (p.programIds.length === 0 || ok(p.programIds)) ? d.responsibleId : '';
      })(),
    });
  }
  function changeCompanies(companyId: string, companyIds: string[]) {
    const live = new Set([companyId, ...companyIds].filter(Boolean));
    set({ companyId, companyIds: companyIds.filter((c) => c !== companyId), participantIds: d.participantIds.filter((id) => { const p = options.people.find((x) => x.id === id); return !p?.companyId || live.has(p.companyId); }) });
  }
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id));

  async function save(acknowledgeConflicts: boolean) {
    const local: Record<string, string> = {};
    if (!d.day) local.day = 'تاریخ را انتخاب کنید.';
    if (d.multiDay && !d.endDay) local.endDay = 'تاریخ پایان را انتخاب کنید.';
    if (!d.typeId) local.typeId = 'نوع رویداد را انتخاب کنید.';
    if (startsAt && endsAt && endsAt <= startsAt) local.end = 'پایان باید بعد از شروع باشد.';
    if (moved && !d.reason.trim()) local.reason = 'دلیل تغییر زمان را بنویسید.';
    if (Object.keys(local).length) {
      setErrors(local);
      setError('چند مورد را بررسی کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const body = {
        title: d.title,
        ...(classCover ? { coverFileId: await uploadFeaturedImage(cover) } : {}),
        typeId: d.typeId,
        startsAt,
        endsAt,
        timezone: d.timezone,
        programId: d.programId || null,
        companyId: d.companyId || null,
        companyIds: d.companyIds,
        responsibleId: d.responsibleId || null,
        participantIds: d.participantIds,
        location: d.location,
        meetingUrl: d.meetingUrl || null,
        relatedLabel: d.relatedLabel,
        description: d.description,
        notes: d.notes,
        reason: d.reason,
        version: event?.version ?? null,
        acknowledgeConflicts,
      };
      const saved = await api<CalendarEventDetail>(event ? `${CALENDAR_API[kind]}/events/${event.id}` : `${CALENDAR_API[kind]}/events`, { method: event ? 'PUT' : 'POST', body });
      router.push(eventHref(kind, saved.id));
      router.refresh();
    } catch (e) {
      const err = e as ClientApiError;
      const b = err.body as { code?: string; conflicts?: EventConflictView[] } | undefined;
      if (err.status === 409 && b?.code === 'conflict' && b.conflicts) {
        setConflicts(b.conflicts);
      } else {
        const f = { ...(err.fields ?? {}) };
        if (f.startsAt) f.start = f.startsAt;
        if (f.endsAt) f.end = f.endsAt;
        setErrors(f);
        setError(err.message);
      }
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
      className="grid grid-cols-1 gap-6 lg:grid-cols-[1.5fr_1fr]"
    >
      <Card className="min-w-0 space-y-5 p-5 md:p-6">
        <h2 className="text-lg font-semibold">جزئیات رویداد</h2>
        {error ? <Alert tone="danger" title={error} /> : null}
        <Field id="ev-title" label="عنوان رویداد" required error={errors.title}>
          <Input id="ev-title" value={d.title} maxLength={CALENDAR_LIMITS.titleMax} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field id="ev-type" label="نوع رویداد" required error={errors.typeId}>
          <Select id="ev-type" value={d.typeId} onChange={(e) => set({ typeId: e.target.value })}>
            <option value="">انتخاب کنید</option>
            {options.types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            {event && !options.types.some((t) => t.id === event.typeId) ? <option value={event.typeId}>{event.type.label} (بایگانی)</option> : null}
          </Select>
        </Field>
        {classCover ? <FeaturedImageField currentId={event?.coverFileId} selection={cover} onChange={setCover} disabled={busy} /> : null}
        <Field id="ev-day" label={d.multiDay ? 'تاریخ شروع' : 'تاریخ'} required error={errors.day}>
          <DateInput id="ev-day" value={d.day} cal={cal} label="تاریخ" onChange={(v) => set({ day: v, endDay: d.multiDay && d.endDay >= v ? d.endDay : v })} />
        </Field>
        <Checkbox label="تا روز دیگری ادامه دارد (مثلاً کارگاه چندروزه)" checked={d.multiDay} onChange={(e) => set({ multiDay: e.target.checked, endDay: e.target.checked ? addDays(d.day || today(), 1) : d.day })} />
        {d.multiDay ? (
          <Field id="ev-end-day" label="تاریخ پایان" required error={errors.endDay}>
            <DateInput id="ev-end-day" value={d.endDay} cal={cal} label="تاریخ پایان" onChange={(v) => set({ endDay: v })} />
          </Field>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="ev-start" label="ساعت شروع" required error={errors.start}>
            <TimeField id="ev-start" label="شروع" value={d.start} onChange={(v) => set({ start: v })} />
          </Field>
          <Field id="ev-end" label="ساعت پایان" required error={errors.end}>
            <TimeField id="ev-end" label="پایان" value={d.end} onChange={(v) => set({ end: v })} />
          </Field>
          <Field id="ev-tz" label="منطقه‌ی زمانی" error={errors.timezone}>
            <Select id="ev-tz" value={d.timezone} onChange={(e) => set({ timezone: e.target.value as TimeZone })}>
              {TIMEZONES.map((z) => <option key={z} value={z}>{TIMEZONE_LABELS[z]}</option>)}
            </Select>
          </Field>
        </div>
        {startsAt && endsAt && endsAt > startsAt ? <p className="-mt-2 text-[13px] text-muted">{spanText(startsAt, endsAt, cal, d.timezone)}{d.timezone !== DEFAULT_TIMEZONE ? ` (به وقت ${TIMEZONE_LABELS[d.timezone]})` : ''}</p> : null}
        {moved ? (
          <Field id="ev-reason" label="دلیل تغییر زمان" required hint="در سابقه‌ی رویداد می‌ماند." error={errors.reason}>
            <Input id="ev-reason" value={d.reason} maxLength={CALENDAR_LIMITS.reasonMax} onChange={(e) => set({ reason: e.target.value })} />
          </Field>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ev-location" label="مکان" optional error={errors.location}>
            <Input id="ev-location" value={d.location} maxLength={CALENDAR_LIMITS.locationMax} onChange={(e) => set({ location: e.target.value })} />
          </Field>
          <Field id="ev-url" label="نشانی جلسه‌ی آنلاین" optional error={errors.meetingUrl}>
            <Input id="ev-url" type="url" dir="ltr" inputMode="url" placeholder="https://" value={d.meetingUrl} onChange={(e) => set({ meetingUrl: e.target.value })} className="text-start" />
          </Field>
        </div>
        <Field id="ev-related" label="دوره، فعالیت یا فرایند مرتبط" optional error={errors.relatedLabel}>
          <Input id="ev-related" value={d.relatedLabel} maxLength={CALENDAR_LIMITS.relatedMax} onChange={(e) => set({ relatedLabel: e.target.value })} />
        </Field>
        <Field id="ev-desc" label="شرح" optional error={errors.description}>
          <Textarea id="ev-desc" rows={4} value={d.description} maxLength={CALENDAR_LIMITS.textMax} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        {own ? null : (
          <Field id="ev-notes" label="یادداشت داخلی" optional hint="شرکت‌ها یادداشت داخلی را نمی‌بینند." error={errors.notes}>
            <Textarea id="ev-notes" rows={3} value={d.notes} maxLength={CALENDAR_LIMITS.textMax} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
        )}
      </Card>

      <div className="min-w-0 space-y-6">
        <Card className="space-y-5 p-5 md:p-6">
          <h2 className="text-lg font-semibold">برنامه و شرکت‌کنندگان</h2>
          <Field id="ev-program" label="برنامه" required={options.programRequired} optional={!options.programRequired} error={errors.programId} hint={options.programRequired ? undefined : 'بدون برنامه، رویداد عمومی پلتفرم است و همه‌ی کوچ‌ها آن را می‌بینند.'}>
            <Select id="ev-program" value={d.programId} onChange={(e) => changeProgram(e.target.value)}>
              <option value="">{options.programRequired ? 'انتخاب کنید' : 'بدون برنامه (رویداد عمومی)'}</option>
              {options.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          {options.companies.length ? (
            <Field id="ev-company" label="شرکت" required={own} optional={!own} error={errors.companyId}>
              <Select id="ev-company" value={d.companyId} onChange={(e) => changeCompanies(e.target.value, d.companyIds)}>
                {own ? null : <option value="">بدون شرکت</option>}
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          ) : (
            <p className="text-[13px] text-muted">جلسه‌های شما با شرکت‌ها را کوچ یا مدیر برنامه زمان‌بندی می‌کند؛ این‌جا جلسه‌های کادر برنامه را می‌سازید.</p>
          )}
          {companies.filter((c) => c.id !== d.companyId).length ? (
            <fieldset>
              <legend className="text-sm font-medium text-text-strong">دعوت از تیم شرکت‌های دیگر <span className="font-normal text-muted">(اختیاری؛ برای کلاس یا جلسه‌ی مشترک)</span></legend>
              <p className="text-[13px] text-muted">هر شرکت فقط نام خودش را در رویداد می‌بیند.</p>
              {errors.companyIds ? <p className="text-[13px] text-danger">{errors.companyIds}</p> : null}
              <div className="mt-1 max-h-48 space-y-0.5 overflow-y-auto">
                {companies.filter((c) => c.id !== d.companyId).map((c) => (
                  <Checkbox key={c.id} label={c.name} checked={d.companyIds.includes(c.id)} onChange={(e) => changeCompanies(d.companyId, toggle(d.companyIds, c.id, e.target.checked))} />
                ))}
              </div>
            </fieldset>
          ) : null}
          {own ? null : (
            <Field id="ev-responsible" label="مسئول رویداد" optional error={errors.responsibleId}>
              <Select id="ev-responsible" value={d.responsibleId} onChange={(e) => set({ responsibleId: e.target.value })}>
                <option value="">بدون مسئول</option>
                {staff.map((p) => <option key={p.id} value={p.id}>{`${p.name} (${p.role})`}</option>)}
              </Select>
            </Field>
          )}
          <fieldset>
            <legend className="text-sm font-medium text-text-strong">شرکت‌کنندگان</legend>
            {errors.participantIds ? <p className="text-[13px] text-danger">{errors.participantIds}</p> : null}
            <p className="mt-2 text-[13px] text-muted">{own ? 'کوچ‌های برنامه' : 'کادر برنامه و مدیران'}</p>
            <div className="grid max-h-56 justify-items-start gap-0.5 overflow-y-auto">
              {staff.length ? staff.map((p) => <Checkbox key={p.id} label={`${p.name} · ${p.role}`} checked={d.participantIds.includes(p.id)} onChange={(e) => set({ participantIds: toggle(d.participantIds, p.id, e.target.checked) })} />) : <p className="text-sm text-muted">کسی در کادر این برنامه نیست.</p>}
            </div>
            {options.companies.length ? <p className="mt-3 text-[13px] text-muted">{own ? 'اعضای تیم شما' : 'اعضای شرکت'}</p> : null}
            {!options.companies.length ? null : members.length ? (
              <div className="grid max-h-56 justify-items-start gap-0.5 overflow-y-auto">
                {members.map((p) => <Checkbox key={p.id} label={own ? p.name : `${p.name} · ${companyName.get(p.companyId!) ?? ''}`} checked={d.participantIds.includes(p.id)} onChange={(e) => set({ participantIds: toggle(d.participantIds, p.id, e.target.checked) })} />)}
              </div>
            ) : (
              <p className="text-sm text-muted">{invited.size ? 'این شرکت عضو فعالی ندارد.' : 'برای دعوت از اعضا، اول شرکت را انتخاب کنید.'}</p>
            )}
          </fieldset>
        </Card>

        {conflicts ? (
          <Alert tone="warning" icon={<TriangleAlert aria-hidden />} title="این زمان با رویدادهای دیگر هم‌پوشانی دارد">
            <ul className="mt-1 space-y-1.5 text-sm">
              {conflicts.map((c, i) => (
                <li key={`${c.id}-${i}`}>
                  <span className="font-medium text-text-strong">{c.title}</span>
                  <span className="block text-[13px] text-muted">{spanText(c.startsAt, c.endsAt, cal)}{c.shared.length ? `، مشترک: ${c.shared.join('، ')}` : ''}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px]">رویداد خودکار جابه‌جا نمی‌شود. زمان را تغییر دهید یا با آگاهی ذخیره کنید.</p>
            <Button type="button" variant="secondary" className="mt-3" onClick={() => void save(true)} disabled={busy}>ذخیره با وجود هم‌پوشانی</Button>
          </Alert>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={busy}>انصراف</Button>
          <Button variant="accent" type="submit" disabled={busy} aria-busy={busy}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Save aria-hidden />} {event ? 'ذخیره‌ی تغییرات' : 'ساختن رویداد'}
          </Button>
        </div>
      </div>
    </form>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

/** 24-hour time as two selects (hour, minute in 5-minute steps) with Persian digits, the same on every browser. */
export function TimeField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const [h, m] = value.split(':') as [string, string];
  const minutes = MINUTES.includes(m) ? MINUTES : [...MINUTES, m].sort();
  return (
    <div className="flex items-center gap-2" dir="ltr">
      <Select id={id} aria-label={`ساعت ${label}`} value={h} onChange={(e) => onChange(`${e.target.value}:${m}`)} className="min-w-0 flex-1 ps-3 pe-8">
        {HOURS.map((x) => <option key={x} value={x}>{toPersianDigits(x)}</option>)}
      </Select>
      <span className="text-muted" aria-hidden>:</span>
      <Select aria-label={`دقیقه ${label}`} value={m} onChange={(e) => onChange(`${h}:${e.target.value}`)} className="min-w-0 flex-1 ps-3 pe-8">
        {minutes.map((x) => <option key={x} value={x}>{toPersianDigits(x)}</option>)}
      </Select>
    </div>
  );
}

/** Jalali selects or a native Gregorian date input, by the user's calendar; the value is always Gregorian. */
export function DateInput({ id, value, cal, label, onChange }: { id: string; value: string; cal: CalendarSystem; label: string; onChange: (v: string) => void }) {
  if (cal === 'jalali') return <JalaliDateField id={id} value={value} onChange={onChange} label={label} />;
  return <Input id={id} type="date" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} className="text-start" />;
}
