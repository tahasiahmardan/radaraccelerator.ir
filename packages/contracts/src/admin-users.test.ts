import { describe, expect, it } from 'vitest';
import { ADMIN_PERMISSIONS, PERMISSION_AREAS, expandPermissions } from './access.js';
import { createUserSchema, permissionProfileSchema, userQuerySchema } from './admin-users.js';

describe('permission catalogue', () => {
  it('every permission appears exactly once in the matrix', () => {
    const shown = PERMISSION_AREAS.flatMap((a) => [...Object.values(a.levels).map((l) => l!.permission), ...(a.extra ?? []).map((l) => l.permission)]);
    expect([...shown].sort()).toEqual([...ADMIN_PERMISSIONS].sort());
  });
  it('any level implies view of the same area, and drops unknown keys', () => {
    expect(expandPermissions(['users.permissions', 'nope.x', 'system.manage'])).toEqual(['users.view', 'users.permissions', 'system.manage']);
  });
});

describe('admin user forms', () => {
  it('accepts an initial MFA choice only for administrator roles', () => {
    const input = { fullName: 'مدیر جدید', mobile: '09120000000', adminMfaEnabled: false };
    for (const role of ['admin', 'super_admin']) {
      expect(createUserSchema.parse({ ...input, roles: [role] }).adminMfaEnabled).toBe(false);
    }
    expect(createUserSchema.safeParse({ ...input, roles: ['coach'] }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...input, roles: ['admin'], adminMfaEnabled: 'false' }).success).toBe(false);
  });

  it('normalises the new user and an empty email', () => {
    const r = createUserSchema.parse({ fullName: ' کوچ   جدید ', mobile: '۰۹۱۲۰۰۰۰۰۰۰', email: '', roles: ['coach'] });
    expect(r).toEqual({ fullName: 'کوچ جدید', mobile: '09120000000', email: null, roles: ['coach'] });
  });
  it('refuses the company role and an empty role list', () => {
    expect(createUserSchema.safeParse({ fullName: 'کوچ جدید', mobile: '09120000000', roles: ['company_member'] }).success).toBe(false);
    expect(createUserSchema.safeParse({ fullName: 'کوچ جدید', mobile: '09120000000', roles: [] }).success).toBe(false);
  });
  it('rejects an invalid email with a Persian message', () => {
    const r = createUserSchema.safeParse({ fullName: 'کوچ جدید', mobile: '09120000000', email: 'x@', roles: ['coach'] });
    expect(r.error?.issues[0]?.message).toBe('ایمیل معتبر نیست.');
  });
  it('profiles need a name and at least one known permission', () => {
    expect(permissionProfileSchema.safeParse({ name: 'پشتیبانی', permissions: ['support.manage'] }).success).toBe(true);
    expect(permissionProfileSchema.safeParse({ name: 'پشتیبانی', permissions: [] }).success).toBe(false);
    expect(permissionProfileSchema.safeParse({ name: 'پشتیبانی', permissions: ['root'] }).success).toBe(false);
  });
  it('query defaults', () => {
    expect(userQuerySchema.parse({})).toEqual({ q: '', role: 'all', status: 'all', page: 1 });
  });
});
