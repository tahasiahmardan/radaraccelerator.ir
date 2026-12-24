import { z } from 'zod';
import type { Role } from './access.js';
import { toAsciiDigits } from './auth.js';
import { YMD } from './jalali.js';
import { PROGRAM_SLUG, programPublicInfoSchema } from './programs.js';

/**
 * Admin › Programs & Activities (Admin spec §4): the list and the guided program builder (4.2).
 * Admission stages (3.4) and courses (6.2) join the builder as their modules are built.
 */

export const PROGRAM_STATUSES = ['draft', 'upcoming', 'ongoing', 'completed', 'archived'] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];
export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  draft: 'پیش‌نویس',
  upcoming: 'پیش رو',
  ongoing: 'در حال اجرا',
  completed: 'پایان‌یافته',
  archived: 'بایگانی‌شده',
};

/**
 * Lifecycle moves an admin can make (P-19). Publishing (draft → upcoming) shows the program on the
 * public site; going back to draft hides it again. Archived programs are read-only; restoring brings
 * them back to completed.
 */
export const PROGRAM_TRANSITIONS: Record<ProgramStatus, readonly ProgramStatus[]> = {
  draft: ['upcoming'],
  upcoming: ['ongoing', 'draft'],
  ongoing: ['completed'],
  completed: ['archived'],
  archived: ['completed'],
};

export const PROGRAM_TRANSITION_LABELS: Record<`${ProgramStatus}>${ProgramStatus}`, string> = {
  'draft>upcoming': 'انتشار برنامه',
  'upcoming>ongoing': 'شروع برنامه',
  'upcoming>draft': 'برگرداندن به پیش‌نویس',
  'ongoing>completed': 'پایان برنامه',
  'completed>archived': 'بایگانی',
  'archived>completed': 'خروج از بایگانی',
} as Record<`${ProgramStatus}>${ProgramStatus}`, string>;

/** Statuses visitors can see on the public site. */
export const PUBLIC_PROGRAM_STATUSES: readonly ProgramStatus[] = ['upcoming', 'ongoing', 'completed'];

/** Program staff. Each needs the matching platform role (Admin spec §4.2, «each program has its own coaching workspace»). */
export const PROGRAM_STAFF_ROLES = ['admin', 'coach', 'mentor', 'evaluator', 'council'] as const;
export type ProgramStaffRole = (typeof PROGRAM_STAFF_ROLES)[number];
export const PROGRAM_STAFF_LABELS: Record<ProgramStaffRole, { one: string; many: string; hint: string }> = {
  admin: { one: 'مسئول برنامه', many: 'مسئولان برنامه', hint: 'مدیرهایی که پاسخ‌گوی این برنامه‌اند.' },
  coach: { one: 'کوچ', many: 'کوچ‌ها', hint: 'وارد فضای کوچینگ همین برنامه می‌شوند.' },
  mentor: { one: 'منتور', many: 'منتورها', hint: 'در دسترس شرکت‌های همین برنامه.' },
  evaluator: { one: 'ارزیاب', many: 'ارزیاب‌ها', hint: 'در مراحل ارزیابی پذیرش این برنامه.' },
  council: { one: 'عضو شورا', many: 'اعضای شورای راهبردی', hint: 'در ارزیابی نهایی پذیرش این برنامه.' },
};
export const STAFF_ROLE_REQUIRES: Record<ProgramStaffRole, readonly Role[]> = {
  admin: ['admin', 'super_admin'],
  coach: ['coach'],
  mentor: ['mentor'],
  evaluator: ['evaluator'],
  council: ['council'],
};

export const PROGRAM_STEPS = ['general', 'schedule', 'capacity', 'staff', 'admission', 'review'] as const;
export type ProgramStep = (typeof PROGRAM_STEPS)[number];
export const PROGRAM_STEP_LABELS: Record<ProgramStep, string> = {
  general: 'اطلاعات کلی',
  schedule: 'تاریخ‌ها و ثبت‌نام',
  capacity: 'ظرفیت و قیمت',
  staff: 'کارکنان و کوچ‌ها',
  admission: 'مراحل پذیرش',
  review: 'بازبینی و انتشار',
};

export const ADMIN_PROGRAMS_PAGE_SIZE = 20;

// ── inputs ──────────────────────────────────────────────────────────────────

const text = (min: number, max: number, label: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(min, `${label} را کامل وارد کنید.`).max(max, `${label} حداکثر ${max} نویسه است.`));

const optionalText = (max: number, label: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().max(max, `${label} حداکثر ${max} نویسه است.`))
    .transform((v) => (v === '' ? null : v));

const ymd = z.string().regex(YMD, 'تاریخ معتبر نیست.');
const optionalYmd = z.union([ymd, z.literal(''), z.null()]).transform((v) => (v ? v : null));

/** Optimistic concurrency: every write names the version it was based on. */
const version = { expectedUpdatedAt: z.iso.datetime({ offset: true }) };

export const programQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  status: z.enum([...PROGRAM_STATUSES, 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});
export type ProgramQuery = z.output<typeof programQuerySchema>;

const generalFields = {
  coverFileId: z.uuid().nullable().optional(),
  title: text(3, 120, 'نام برنامه'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === '' ? null : v))
    .pipe(z.string().max(60, 'نشانی حداکثر ۶۰ نویسه است.').regex(PROGRAM_SLUG, 'فقط حروف کوچک انگلیسی، عدد و خط تیره، مثل export-2026.').nullable()),
  summary: optionalText(300, 'خلاصه'),
  description: z
    .string()
    .transform((v) => v.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    .pipe(z.string().max(6000, 'توضیح حداکثر ۶۰۰۰ نویسه است.'))
    .transform((v) => (v === '' ? null : v)),
  eligibility: z
    .array(z.string())
    .transform((list) => list.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean))
    .pipe(programPublicInfoSchema.shape.eligibility),
};

export const createProgramSchema = z.object(generalFields);
export type CreateProgramInput = z.input<typeof createProgramSchema>;
export const programGeneralSchema = z.object({ ...generalFields, ...version });
export type ProgramGeneralInput = z.input<typeof programGeneralSchema>;

/** Calendar days in Gregorian `YYYY-MM-DD` (entered in Jalali). The application window covers whole Tehran days. */
export const programScheduleSchema = z
  .object({ startsOn: optionalYmd, endsOn: optionalYmd, applyFrom: optionalYmd, applyUntil: optionalYmd, ...version })
  .superRefine((v, ctx) => {
    if (v.startsOn && v.endsOn && v.endsOn < v.startsOn) ctx.addIssue({ code: 'custom', path: ['endsOn'], message: 'پایان برنامه باید بعد از شروع آن باشد.' });
    if (v.applyFrom && v.applyUntil && v.applyUntil < v.applyFrom) ctx.addIssue({ code: 'custom', path: ['applyUntil'], message: 'پایان ثبت‌نام باید بعد از شروع آن باشد.' });
    if (!v.applyFrom !== !v.applyUntil) ctx.addIssue({ code: 'custom', path: [v.applyFrom ? 'applyUntil' : 'applyFrom'], message: 'شروع و پایان ثبت‌نام را با هم وارد کنید.' });
  });
export type ProgramScheduleInput = z.input<typeof programScheduleSchema>;

const wholeNumber = (label: string, max: number) =>
  z
    .union([z.string(), z.number(), z.null()])
    .transform((v) => (v === null ? '' : toAsciiDigits(String(v)).replace(/[,٬\s]/g, '')))
    .pipe(z.string().regex(/^\d*$/, `${label} باید عدد صحیح باشد.`))
    .transform((v) => (v === '' ? null : Number(v)))
    .pipe(z.number().int().min(1, `${label} دست‌کم ۱ است.`).max(max, `${label} حداکثر ${max.toLocaleString('fa-IR')} است.`).nullable());

/**
 * Price is entered in Toman and stored in IRR (×10). `unset` = not decided yet; `free` = no fee.
 * Collecting it waits for the payment module (7.1); the public page does not show it until then.
 */
export const PRICE_KINDS = ['unset', 'free', 'paid'] as const;
export type PriceKind = (typeof PRICE_KINDS)[number];
export const programCapacitySchema = z
  .object({
    capacity: wholeNumber('ظرفیت', 10_000),
    priceKind: z.enum(PRICE_KINDS),
    priceToman: wholeNumber('مبلغ', 100_000_000_000),
    ...version,
  })
  .superRefine((v, ctx) => {
    if (v.priceKind === 'paid' && !v.priceToman) ctx.addIssue({ code: 'custom', path: ['priceToman'], message: 'مبلغ را به تومان وارد کنید.' });
  });
export type ProgramCapacityInput = z.input<typeof programCapacitySchema>;

export const programStaffSchema = z.object({
  staff: z
    .array(z.object({ userId: z.uuid(), role: z.enum(PROGRAM_STAFF_ROLES) }))
    .max(200, 'حداکثر ۲۰۰ نفر.'),
  ...version,
});
export type ProgramStaffInput = z.input<typeof programStaffSchema>;

export const programStatusSchema = z.object({ status: z.enum(PROGRAM_STATUSES), ...version });

// ── views ───────────────────────────────────────────────────────────────────

export interface PersonRef {
  id: string;
  fullName: string;
}

export interface AdminProgramRow {
  id: string;
  title: string;
  slug: string | null;
  status: ProgramStatus;
  startsOn: string | null;
  endsOn: string | null;
  applyFrom: string | null;
  applyUntil: string | null;
  capacity: number | null;
  /** Responsible admins (staff role admin). */
  leads: PersonRef[];
  staffCounts: Record<ProgramStaffRole, number>;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProgramPage {
  items: AdminProgramRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<ProgramStatus | 'all', number>;
}

export interface ProgramStaffMember extends PersonRef {
  role: ProgramStaffRole;
  /** False when the account was deactivated or lost the role after being added. */
  eligible: boolean;
}

export interface ReadinessItem {
  key: string;
  label: string;
  step: ProgramStep;
  ok: boolean;
  /** Blocking items must pass before the program is published; the rest are advice. */
  blocking: boolean;
}

export interface ProgramActivity {
  id: string;
  at: string;
  action: string;
  actor: PersonRef | null;
  data: unknown;
}

export interface AdminProgramDetail extends AdminProgramRow {
  coverFileId?: string | null;
  summary: string | null;
  description: string | null;
  eligibility: string[];
  /** IRR; null = not decided, 0 = free. */
  priceIrr: number | null;
  staff: ProgramStaffMember[];
  readiness: ReadinessItem[];
  activity: ProgramActivity[];
}

export interface StaffCandidate extends PersonRef {
  roles: ProgramStaffRole[];
}

export const PROGRAM_ACTIVITY_LABELS: Record<string, string> = {
  'program.created': 'برنامه ساخته شد',
  'program.general_updated': 'اطلاعات کلی ویرایش شد',
  'program.schedule_updated': 'تاریخ‌ها ویرایش شد',
  'program.capacity_updated': 'ظرفیت و قیمت ویرایش شد',
  'program.staff_changed': 'کارکنان تغییر کرد',
  'program.status_changed': 'وضعیت تغییر کرد',
};

export function priceKindOf(priceIrr: number | null): PriceKind {
  return priceIrr === null ? 'unset' : priceIrr === 0 ? 'free' : 'paid';
}
