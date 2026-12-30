import { z } from 'zod';
import type { AdminPermission, Role } from './access.js';
import type { WorkspaceKey } from './workspaces.js';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Converts Persian/Arabic digits to ASCII so users can type either. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (d) => {
    const p = PERSIAN_DIGITS.indexOf(d);
    return String(p >= 0 ? p : ARABIC_DIGITS.indexOf(d));
  });
}

/** Normalises Iranian mobile numbers to 09XXXXXXXXX. Returns null if invalid. */
export function normalizeMobile(input: string): string | null {
  let v = toAsciiDigits(input).replace(/[\s\-()]/g, '');
  if (v.startsWith('+98')) v = `0${v.slice(3)}`;
  else if (v.startsWith('0098')) v = `0${v.slice(4)}`;
  else if (v.startsWith('98') && v.length === 12) v = `0${v.slice(2)}`;
  else if (v.startsWith('9') && v.length === 10) v = `0${v}`;
  return /^09\d{9}$/.test(v) ? v : null;
}

export const OTP_LENGTH = 5;

export const mobileSchema = z
  .string()
  .transform((v, ctx) => {
    const m = normalizeMobile(v);
    if (!m) {
      ctx.addIssue({ code: 'custom', message: 'شماره‌ی موبایل معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹' });
      return z.NEVER;
    }
    return m;
  });

/**
 * Why the code is requested. `register` also sends the code to numbers that have no account yet;
 * `sign_in` sends it only to existing active accounts. The response is the same either way.
 */
export const OTP_PURPOSES = ['sign_in', 'register', 'password_reset'] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];
export type InternalOtpPurpose = OtpPurpose | 'password_mfa' | 'password_setup' | `admin_mfa_${'enable' | 'disable'}:${string}`;

export const requestOtpSchema = z.object({
  mobile: mobileSchema,
  purpose: z.enum(OTP_PURPOSES).default('sign_in'),
});
export type RequestOtpInput = z.input<typeof requestOtpSchema>;

export const verifyOtpSchema = z.object({
  mobile: mobileSchema,
  code: z
    .string()
    .transform(toAsciiDigits)
    .pipe(z.string().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `کد ${OTP_LENGTH} رقمی است.`)),
});
export type VerifyOtpInput = z.input<typeof verifyOtpSchema>;

/** Collapses repeated spaces and trims, so names are stored the way they are shown. */
const personText = (min: number, max: number, label: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(
      z
        .string()
        .min(min, `${label} را کامل وارد کنید.`)
        .max(max, `${label} حداکثر ${max} نویسه است.`),
    );

export const registerDetailsSchema = z.object({
  fullName: personText(3, 80, 'نام و نام خانوادگی'),
  companyName: personText(2, 120, 'نام شرکت یا تیم'),
  mobile: mobileSchema,
});
export type RegisterDetailsInput = z.input<typeof registerDetailsSchema>;

export const registerSchema = registerDetailsSchema.extend({ code: verifyOtpSchema.shape.code });
export type RegisterInput = z.input<typeof registerSchema>;

export interface RegisterResult {
  /**
   * false when the number already had an account: the user is signed in to it and nothing is
   * changed (the details typed on the form are not applied).
   */
  created: boolean;
}

export interface RequestOtpResult {
  /** Seconds until a new code may be requested. */
  resendAfter: number;
  /** Seconds until this code expires. */
  expiresIn: number;
}

export const preferencesSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
  density: z.enum(['comfortable', 'compact']),
  fontSize: z.enum(['normal', 'large']),
  sidebarCollapsed: z.boolean(),
  calendar: z.enum(['jalali', 'gregorian']),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const updatePreferencesSchema = preferencesSchema.partial();
export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  density: 'comfortable',
  fontSize: 'normal',
  sidebarCollapsed: false,
  calendar: 'jalali',
};

export interface Me {
  id: string;
  fullName: string;
  mobile: string;
  roles: Role[];
  /** Workspaces this user may enter, first is the default landing workspace. */
  workspaces: WorkspaceKey[];
  company: { id: string; name: string } | null;
  /** Effective admin permissions (implications applied), so the interface shows only what the API allows. */
  adminPermissions: AdminPermission[];
  preferences: Preferences;
}

export interface ApiError {
  statusCode: number;
  message: string;
  code?: string;
}

/** Preserve the exact entered passphrase (no trimming, digit conversion, or truncation). */
export const newPasswordSchema = z.string().min(8, 'رمز عبور باید حداقل ۸ نویسه باشد.').max(128, 'رمز عبور حداکثر ۱۲۸ نویسه است.').refine((v) => new Set(v).size > 2, 'رمز عبور ساده است؛ از یک عبارت متنوع استفاده کنید.');
const existingPasswordSchema = z.string().min(1).max(128);
export const passwordProofSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const passwordSignInSchema = z.object({
  mobile: mobileSchema,
  password: existingPasswordSchema,
  code: verifyOtpSchema.shape.code.optional(),
  proof: passwordProofSchema.optional(),
});
/** Password-only sign-in is reserved for explicitly provisioned, non-admin seed identities. */
export function isDemoLoginId(value: string): boolean {
  return /^demo-user-(01|02|03|04|11|12|13|14|15|31)$/.test(value);
}
export const demoLoginSchema = z.object({
  username: z.string().trim().toLowerCase().refine(isDemoLoginId, 'شناسهٔ حساب آزمایشی معتبر نیست.'),
  password: existingPasswordSchema,
}).strict();
export const demoPasswordSchema = z.object({
  password: newPasswordSchema.refine(v => v.length >= 12, 'رمز آزمایشی باید دست‌کم ۱۲ نویسه باشد.'),
}).strict();
export const verifySetupCodeSchema = z.object({ code: verifyOtpSchema.shape.code });
export const adminMfaSchema = z.object({
  enabled: z.boolean(),
  currentPassword: existingPasswordSchema,
  code: verifyOtpSchema.shape.code.optional(),
}).strict();
export type AdminMfaResult = { ok: true } | ({ ok: false } & RequestOtpResult);

export const setPasswordSchema = z.object({
  password: newPasswordSchema,
  currentPassword: existingPasswordSchema.optional(),
  code: verifyOtpSchema.shape.code.optional(),
  proof: passwordProofSchema.optional(),
});
export const resetPasswordSchema = z.object({ mobile: mobileSchema, code: verifyOtpSchema.shape.code.optional(), proof: passwordProofSchema.optional(), password: newPasswordSchema }).refine(v => !!v.code !== !!v.proof, 'تأیید شماره لازم است.');
export interface PasswordStatus {
  hasPassword: boolean;
  requiresMfa: boolean;
  canEnroll: boolean;
}
export type OtpSignInResult = { ok: true } | { ok: false; requiresPassword: true; proof: string };
export type PasswordSignInResult = { ok: true } | { ok: false; requiresOtp: true; resendAfter: number; expiresIn: number };
