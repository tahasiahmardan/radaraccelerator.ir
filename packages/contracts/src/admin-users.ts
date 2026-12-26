import { z } from 'zod';
import { ADMIN_PERMISSIONS, ROLES, type AdminPermission, type Role } from './access.js';
import { mobileSchema } from './auth.js';

/** Users & Access Management (Admin spec §5). */

export const USER_STATUSES = ['active', 'inactive', 'archived'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
export const USER_STATUS_LABELS: Record<UserStatus, string> = { active: 'فعال', inactive: 'غیرفعال', archived: 'بایگانی‌شده' };

/**
 * Roles an admin assigns here. The company role comes with a company (sign-up, or team invites in 4.1),
 * so it is shown but not assigned on this page (P-17). Admin and super admin need `users.permissions`.
 */
export const ASSIGNABLE_ROLES = ['coach', 'mentor', 'evaluator', 'council', 'admin', 'super_admin'] as const satisfies readonly Role[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];
export const PRIVILEGED_ROLES: readonly Role[] = ['admin', 'super_admin'];

export const ADMIN_USERS_PAGE_SIZE = 20;

const text = (min: number, max: number, label: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(min, `${label} را کامل وارد کنید.`).max(max, `${label} حداکثر ${max} نویسه است.`));

const emailSchema = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v.toLowerCase()))
  .pipe(z.email('ایمیل معتبر نیست.').max(200).nullable());

export const userQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  role: z.enum([...ROLES, 'all']).optional().default('all'),
  status: z.enum([...USER_STATUSES, 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
});
export type UserQuery = z.output<typeof userQuerySchema>;

export const createUserSchema = z.object({
  fullName: text(3, 80, 'نام و نام خانوادگی'),
  mobile: mobileSchema,
  email: emailSchema.optional().default(null),
  roles: z.array(z.enum(ASSIGNABLE_ROLES)).min(1, 'دست‌کم یک نقش انتخاب کنید.').max(ASSIGNABLE_ROLES.length),
  adminMfaEnabled: z.boolean().optional(),
}).refine(v => v.adminMfaEnabled === undefined || v.roles.some(r => PRIVILEGED_ROLES.includes(r)), {
  path: ['roles'], message: 'تنظیم ورود دومرحله‌ای فقط برای مدیران است.',
});
export type CreateUserInput = z.input<typeof createUserSchema>;

export const updateUserSchema = z.object({
  fullName: text(3, 80, 'نام و نام خانوادگی'),
  email: emailSchema,
});
export type UpdateUserInput = z.input<typeof updateUserSchema>;

export const setUserStatusSchema = z.object({ status: z.enum(USER_STATUSES) });
export const setUserRolesSchema = z.object({ roles: z.array(z.enum(ASSIGNABLE_ROLES)).max(ASSIGNABLE_ROLES.length) });
export const setUserProfilesSchema = z.object({ profileIds: z.array(z.uuid()).max(50) });

export const permissionProfileSchema = z.object({
  name: text(2, 60, 'نام پروفایل'),
  description: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().max(300, 'توضیح حداکثر ۳۰۰ نویسه است.'))
    .transform((v) => v || null)
    .optional()
    .default(null),
  permissions: z.array(z.enum(ADMIN_PERMISSIONS)).min(1, 'دست‌کم یک مجوز انتخاب کنید.'),
});
export type PermissionProfileInput = z.input<typeof permissionProfileSchema>;

export interface AdminUserRow {
  id: string;
  fullName: string;
  mobile: string;
  email: string | null;
  status: UserStatus;
  roles: Role[];
  profiles: { id: string; name: string }[];
  company: { id: string; name: string } | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface AdminUserPage {
  items: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Counts for the header, independent of filters. */
  counts: { all: number; admins: number };
}

export interface ActivityEntry {
  id: string;
  at: string;
  action: string;
  /** Who did it; null for the system or a signed-out visitor. */
  actor: { id: string; fullName: string } | null;
  /** True when the user is the subject rather than the actor. */
  onThisUser: boolean;
  data: unknown;
}

export interface AdminUserDetail extends AdminUserRow {
  /** Effective admin permissions after implications (empty for non-admins). */
  permissions: AdminPermission[];
  activity: ActivityEntry[];
}

export interface PermissionProfileView {
  id: string;
  key: string | null;
  name: string;
  description: string | null;
  permissions: AdminPermission[];
  /** Built-in profiles keep their key; their name and permissions can still be edited. */
  system: boolean;
  holders: number;
  updatedAt: string;
}

/** Labels for audit actions shown on a user's activity list. Unknown actions show their key. */
export const ACTIVITY_LABELS: Record<string, string> = {
  'user.signed_in': 'ورود به حساب',
  'user.signed_out': 'خروج از حساب',
  'user.bootstrap_super_admin': 'ساخت نخستین مدیر ارشد هنگام راه‌اندازی',
  'user.registered': 'ثبت‌نام شرکت',
  'auth.sign_in_failed': 'تلاش ناموفق برای ورود',
  'user.created': 'ساخت حساب',
  'user.updated': 'ویرایش اطلاعات حساب',
  'user.status_changed': 'تغییر وضعیت حساب',
  'user.roles_changed': 'تغییر نقش‌ها',
  'user.profiles_changed': 'تغییر پروفایل‌های مجوز',
  'permission_profile.created': 'ساخت پروفایل مجوز',
  'permission_profile.updated': 'ویرایش پروفایل مجوز',
  'auth.sign_up_failed': 'تلاش ناموفق برای ثبت‌نام',
  'content.published': 'انتشار محتوای سایت',
};
