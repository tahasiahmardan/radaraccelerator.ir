import { z } from 'zod';
import { YMD } from './jalali.js';

/**
 * Unified calendar (Global spec «Unified Calendar», Admin §4.3 F and §11.2, Coach §3.5 A; 6.3, P-47).
 * One store of events for every workspace. Events and tasks stay different records: tasks are only shown
 * beside events (by due date) and never take part in conflict detection. Instants travel as UTC ISO strings;
 * each event keeps the time zone it was planned in, and every view can show it in Jalali or Gregorian.
 */

export const CALENDAR_LIMITS = {
  titleMax: 160,
  textMax: 4000,
  locationMax: 300,
  relatedMax: 160,
  reasonMax: 500,
  participantsMax: 60,
  companiesMax: 40,
  typesMax: 40,
  /** Longest single event (a multi-day class or workshop). */
  durationDaysMax: 14,
  /** Widest range one calendar request may cover (a 6-week month grid, an agenda of a quarter). */
  rangeDaysMax: 100,
} as const;

// ─── Time zones ──────────────────────────────────────────────────────────────

export const DEFAULT_TIMEZONE = 'Asia/Tehran';
/** Zones an event can be planned in; the platform default is Tehran (D: dates shown Asia/Tehran). */
export const TIMEZONES = ['Asia/Tehran', 'UTC', 'Asia/Dubai', 'Europe/Istanbul', 'Europe/Berlin', 'Europe/London', 'Asia/Shanghai'] as const;
export type TimeZone = (typeof TIMEZONES)[number];
export const TIMEZONE_LABELS: Record<TimeZone, string> = {
  'Asia/Tehran': 'تهران',
  UTC: 'UTC',
  'Asia/Dubai': 'دبی',
  'Europe/Istanbul': 'استانبول',
  'Europe/Berlin': 'برلین',
  'Europe/London': 'لندن',
  'Asia/Shanghai': 'شانگهای',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Offset of a zone from UTC at an instant, in minutes (Tehran: +210). */
export function zoneOffset(instant: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

/** Wall-clock day and time in a zone → the instant. `ymd` is Gregorian `YYYY-MM-DD`, `hm` is `HH:MM`. */
export function zonedInstant(ymd: string, hm: string, tz: string): Date {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const [h, mi] = hm.split(':').map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let t = guess - zoneOffset(new Date(guess), tz) * 60000;
  // Second pass for days when the offset changes (DST); Tehran has none since 2022.
  t = guess - zoneOffset(new Date(t), tz) * 60000;
  return new Date(t);
}

/** An instant → the wall-clock day (`YYYY-MM-DD`) and time (`HH:MM`) in a zone. */
export function zonedParts(instant: Date, tz: string): { ymd: string; hm: string } {
  const shifted = new Date(instant.getTime() + zoneOffset(instant, tz) * 60000);
  return { ymd: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`, hm: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}` };
}

// ─── Event types ─────────────────────────────────────────────────────────────

/** Colour of an event type, as a design-token tone (never a raw colour). */
export const EVENT_TONES = ['primary', 'accent', 'success', 'warning', 'danger', 'neutral'] as const;
export type EventTone = (typeof EVENT_TONES)[number];
export const EVENT_TONE_LABELS: Record<EventTone, string> = { primary: 'آبی', accent: 'نارنجی', success: 'سبز', warning: 'زرد', danger: 'قرمز', neutral: 'خاکستری' };

/** Types named in the calendar spec §5; seeded as system types (renamable, not removable). */
export const SYSTEM_EVENT_TYPES = [
  { key: 'coaching', label: 'جلسه‌ی کوچینگ', tone: 'primary' },
  { key: 'mentoring', label: 'جلسه‌ی منتورینگ', tone: 'success' },
  { key: 'admission_interview', label: 'مصاحبه‌ی پذیرش', tone: 'accent' },
  { key: 'language_evaluation', label: 'ارزیابی زبان', tone: 'warning' },
  { key: 'psychological_evaluation', label: 'ارزیابی روان‌شناختی', tone: 'warning' },
  { key: 'specialized_evaluation', label: 'ارزیابی تخصصی', tone: 'warning' },
  { key: 'council_interview', label: 'مصاحبه‌ی شورای راهبردی', tone: 'danger' },
  { key: 'project_evaluation', label: 'جلسه‌ی ارزیابی پروژه', tone: 'danger' },
  { key: 'class', label: 'کلاس و جلسه‌ی آموزشی', tone: 'primary' },
  { key: 'other', label: 'سایر جلسه‌ها و رویدادها', tone: 'neutral' },
] as const satisfies readonly { key: string; label: string; tone: EventTone }[];

const text = (label: string, min: number, max: number) =>
  z.string().trim().min(min, `${label} دست‌کم ${min.toLocaleString('fa-IR')} نویسه است.`).max(max, `${label} حداکثر ${max.toLocaleString('fa-IR')} نویسه است.`);
const optionalText = (label: string, max: number) => z.string().trim().max(max, `${label} حداکثر ${max.toLocaleString('fa-IR')} نویسه است.`).optional().default('');
const optionalId = z.union([z.uuid(), z.literal(''), z.null()]).optional().transform((v) => (v ? v : null));
const version = z.number().int().min(1);

export const eventTypeInputSchema = z.object({
  label: text('نام نوع رویداد', 2, 60),
  tone: z.enum(EVENT_TONES),
  archived: z.boolean().optional().default(false),
});

export interface EventTypeView {
  id: string;
  key: string | null;
  label: string;
  tone: EventTone;
  archived: boolean;
  system: boolean;
  /** Events of this type, cancelled ones included. */
  events: number;
}

// ─── Events ──────────────────────────────────────────────────────────────────

export const EVENT_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];
export const EVENT_STATUS_LABELS: Record<EventStatus, string> = { scheduled: 'برنامه‌ریزی‌شده', completed: 'برگزار شد', cancelled: 'لغو شد' };

const url = z
  .union([z.url({ protocol: /^https?$/, message: 'نشانی جلسه‌ی آنلاین باید با http یا https شروع شود.' }).max(500, 'نشانی حداکثر ۵۰۰ نویسه است.'), z.literal(''), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

export const eventInputSchema = z
  .object({
    coverFileId: z.uuid().nullable().optional(),
    title: text('عنوان رویداد', 3, CALENDAR_LIMITS.titleMax),
    description: optionalText('شرح', CALENDAR_LIMITS.textMax),
    typeId: z.uuid('نوع رویداد را انتخاب کنید.'),
    startsAt: z.iso.datetime({ offset: true, message: 'زمان شروع معتبر نیست.' }),
    endsAt: z.iso.datetime({ offset: true, message: 'زمان پایان معتبر نیست.' }),
    timezone: z.enum(TIMEZONES).optional().default(DEFAULT_TIMEZONE),
    location: optionalText('مکان', CALENDAR_LIMITS.locationMax),
    meetingUrl: url,
    programId: optionalId,
    companyId: optionalId,
    responsibleId: optionalId,
    participantIds: z.array(z.uuid()).max(CALENDAR_LIMITS.participantsMax, `حداکثر ${CALENDAR_LIMITS.participantsMax} نفر.`).optional().default([]),
    /** Companies whose whole team is invited (a class for several companies). */
    companyIds: z.array(z.uuid()).max(CALENDAR_LIMITS.companiesMax, `حداکثر ${CALENDAR_LIMITS.companiesMax} شرکت.`).optional().default([]),
    relatedLabel: optionalText('مورد مرتبط', CALENDAR_LIMITS.relatedMax),
    notes: optionalText('یادداشت', CALENDAR_LIMITS.textMax),
    /** Why the time changed; kept in the history of a rescheduled event. */
    reason: optionalText('دلیل تغییر', CALENDAR_LIMITS.reasonMax),
    /** null when creating. */
    version: version.nullable().optional().default(null),
    /** Save even though the time overlaps other events (the user saw the warning). */
    acknowledgeConflicts: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    const s = Date.parse(v.startsAt);
    const e = Date.parse(v.endsAt);
    if (!(e > s)) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'پایان باید بعد از شروع باشد.' });
    else if (e - s > CALENDAR_LIMITS.durationDaysMax * 86_400_000) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: `یک رویداد حداکثر ${CALENDAR_LIMITS.durationDaysMax} روز است.` });
  });
export type EventInput = z.output<typeof eventInputSchema>;

export const eventCancelSchema = z.object({ reason: text('دلیل لغو', 3, CALENDAR_LIMITS.reasonMax), version });
export const eventCompleteSchema = z.object({ version });

const optionalUuid = z.union([z.uuid(), z.literal('')]).optional().transform((v) => (v ? v : undefined));
export const calendarQuerySchema = z
  .object({
    from: z.string().regex(YMD),
    to: z.string().regex(YMD),
    programId: optionalUuid,
    companyId: optionalUuid,
    typeId: optionalUuid,
    /** A coach, mentor, evaluator or other person organizing, responsible for or attending. */
    personId: optionalUuid,
    status: z.union([z.enum(EVENT_STATUSES), z.literal('')]).optional().transform((v) => (v ? v : undefined)),
    /** Only events that overlap another event. */
    conflicts: z.union([z.literal('1'), z.literal('')]).optional().transform((v) => v === '1'),
    tasks: z.union([z.literal('0'), z.literal('1'), z.literal('')]).optional().transform((v) => v !== '0'),
  })
  .superRefine((v, ctx) => {
    const days = (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000;
    if (!(days >= 0) || days > CALENDAR_LIMITS.rangeDaysMax) ctx.addIssue({ code: 'custom', path: ['to'], message: 'بازه‌ی تاریخ معتبر نیست.' });
  });
export type CalendarQuery = z.output<typeof calendarQuerySchema>;

export interface NamedRef {
  id: string;
  name: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  type: { id: string; label: string; tone: EventTone };
  startsAt: string;
  endsAt: string;
  timezone: TimeZone;
  status: EventStatus;
  location: string;
  meetingUrl: string | null;
  program: NamedRef | null;
  company: NamedRef | null;
  /** Overlaps another live event that shares a person or company. */
  conflict: boolean;
  /** The time was changed at least once. */
  rescheduled: boolean;
  canManage: boolean;
}

export interface CalendarTaskItem {
  id: string;
  title: string;
  dueOn: string;
  status: string;
  company: NamedRef;
  program: NamedRef;
}

export interface CalendarFilters {
  programs: NamedRef[];
  companies: NamedRef[];
  /** Staff who organize, lead or attend events in scope, with their role labels. */
  people: (NamedRef & { roles: string })[];
}

export interface CalendarView {
  from: string;
  to: string;
  events: CalendarEventItem[];
  tasks: CalendarTaskItem[];
  types: EventTypeView[];
  filters: CalendarFilters;
  canCreate: boolean;
  /** Admin only: may edit event types. */
  canManageTypes: boolean;
}

export const EVENT_CHANGE_KINDS = ['created', 'updated', 'rescheduled', 'cancelled', 'completed'] as const;
export type EventChangeKind = (typeof EVENT_CHANGE_KINDS)[number];
export const EVENT_CHANGE_LABELS: Record<EventChangeKind, string> = { created: 'ساخته شد', updated: 'ویرایش شد', rescheduled: 'زمان تغییر کرد', cancelled: 'لغو شد', completed: 'برگزارشده ثبت شد' };

export interface EventChangeDetail {
  label: string;
  before: string;
  after: string;
  time?: boolean;
}

export interface EventChangeView {
  at: string;
  by: string;
  kind: EventChangeKind;
  /** What changed; a time change carries `start|end` ISO pairs so each viewer reads it in their calendar. */
  details: EventChangeDetail[];
  reason: string | null;
}

export interface EventConflictView {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timezone: TimeZone;
  /** Shared people or companies, by name (only names the viewer may see). */
  shared: string[];
}

export interface CalendarEventDetail extends CalendarEventItem {
  coverFileId?: string | null;
  description: string;
  notes: string;
  relatedLabel: string;
  organizer: NamedRef;
  responsible: NamedRef | null;
  participants: { people: (NamedRef & { role: string })[]; companies: NamedRef[] };
  conflicts: EventConflictView[];
  history: EventChangeView[];
  cancelReason: string | null;
  version: number;
  /** Ids, for the edit form. */
  participantIds: string[];
  companyIds: string[];
  typeId: string;
}

/** What the event form may offer the current user. */
export interface EventFormOptions {
  types: EventTypeView[];
  programs: NamedRef[];
  /** Companies with an enrollment, and the programs they are in. */
  companies: (NamedRef & { programIds: string[] })[];
  /** Staff and company members who may be invited; company members carry their company. */
  people: (NamedRef & { role: string; companyId: string | null; programIds: string[] })[];
  /** A coach must pick one of their programs; an admin may leave it empty for a platform-wide event. */
  programRequired: boolean;
}

/** Body of a 409 when the time overlaps other events. */
export interface EventConflictError {
  code: 'conflict';
  message: string;
  conflicts: EventConflictView[];
}
