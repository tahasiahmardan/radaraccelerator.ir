'use client';

import {
  ASSIGNABLE_ROLES,
  isDemoLoginId,
  demoPasswordSchema,
  PRIVILEGED_ROLES,
  ROLE_LABELS,
  updateUserSchema,
  USER_STATUS_LABELS,
  type AdminUserDetail,
  type AssignableRole,
  type PermissionProfileView,
  type UserStatus,
} from '@radar/contracts';
import { Alert, Button, Card, Dialog, Field, Input } from '@radar/ui';
import { Archive, CheckCircle2, Info, Power, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { PasswordField } from '@/components/auth/password-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { PROFILES_BASE } from './bits';
import { PermissionMatrix } from './permission-matrix';
import { RolePicker } from './role-picker';
import { canEditTarget, type EditRights } from './rights';

function useSave<T>(url: string, method: 'PATCH' | 'PUT') {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  async function save(body: T) {
    setBusy(true);
    setError(null);
    setFields({});
    setSaved(false);
    try {
      await api(url, { method, body });
      setSaved(true);
      router.refresh();
    } catch (err) {
      const e = err as ClientApiError;
      if (e.fields && Object.keys(e.fields).length) setFields(e.fields);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, saved, save, setSaved };
}

function SectionCard({ title, description, children, id }: { title: string; description?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <Card className="p-5 md:p-6" aria-labelledby={id ? `${id}-title` : undefined}>
      <h2 id={id ? `${id}-title` : undefined} className="text-lg font-semibold">{title}</h2>
      {description ? <p className="mt-1 text-sm leading-6 text-muted">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

function Saved({ show }: { show: boolean }) {
  return show ? (
    <span role="status" className="inline-flex items-center gap-1.5 text-sm text-success">
      <CheckCircle2 className="size-4" aria-hidden /> ذخیره شد
    </span>
  ) : null;
}

function ReadOnlyNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 flex items-start gap-2 text-[13px] leading-6 text-muted">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

// ── Account details ───────────────────────────────────────────────────────
export function AccountSection({ user, editable }: { user: AdminUserDetail; editable: boolean }) {
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email ?? '');
  const [local, setLocal] = useState<Record<string, string>>({});
  const s = useSave<{ fullName: string; email: string }>(`/admin/users/${user.id}`, 'PATCH');
  const errors = { ...s.fields, ...local };
  const dirty = fullName !== user.fullName || email !== (user.email ?? '');

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = updateUserSchema.safeParse({ fullName, email });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[String(i.path[0])] ??= i.message;
      setLocal(errs);
      return;
    }
    setLocal({});
    void s.save({ fullName, email });
  }

  return (
    <SectionCard title="اطلاعات حساب" id="account">
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field id="fullName" label="نام و نام خانوادگی" error={errors.fullName} required>
          <Input id="fullName" value={fullName} disabled={!editable} onChange={(e) => { setFullName(e.target.value); s.setSaved(false); }} aria-invalid={!!errors.fullName || undefined} aria-describedby={errors.fullName ? 'fullName-error' : undefined} />
        </Field>
        <div className="grid gap-5 md:grid-cols-2">
          <Field id="mobile" label={user.mobile.startsWith('demo-user-') ? 'شناسهٔ آزمایشی' : 'شماره‌ی موبایل'} hint="شناسه‌ی ورود؛ این‌جا عوض نمی‌شود.">
            <Input id="mobile" value={user.mobile} disabled dir="ltr" className="text-start" aria-describedby="mobile-hint" />
          </Field>
          <Field id="email" label="ایمیل" optional error={errors.email}>
            <Input id="email" type="email" dir="ltr" className="text-start" value={email} disabled={!editable} onChange={(e) => { setEmail(e.target.value); s.setSaved(false); }} aria-invalid={!!errors.email || undefined} aria-describedby={errors.email ? 'email-error' : undefined} />
          </Field>
        </div>
        {s.error && !Object.keys(s.fields).length ? <Alert tone="danger" title={s.error} /> : null}
        {editable ? (
          <div className="flex items-center gap-3">
            <Button type="submit" variant="secondary" loading={s.busy} disabled={!dirty}>ذخیره‌ی تغییرات</Button>
            <Saved show={s.saved && !dirty} />
          </div>
        ) : null}
      </form>
    </SectionCard>
  );
}

// ── Roles ─────────────────────────────────────────────────────────────────
export function RolesSection({ user, rights }: { user: AdminUserDetail; rights: EditRights }) {
  const initial = user.roles.filter((r): r is AssignableRole => (ASSIGNABLE_ROLES as readonly string[]).includes(r));
  const [roles, setRoles] = useState<AssignableRole[]>(initial);
  const s = useSave<{ roles: AssignableRole[] }>(`/admin/users/${user.id}/roles`, 'PUT');
  const editable = !rights.self && canEditTarget(rights, user);
  const dirty = [...roles].sort().join() !== [...initial].sort().join();
  const losesAdmin = initial.some((r) => PRIVILEGED_ROLES.includes(r)) && !roles.some((r) => PRIVILEGED_ROLES.includes(r)) && user.profiles.length > 0;
  return (
    <SectionCard title="نقش‌ها" description="هر نقش یک فضای کاری باز می‌کند." id="roles">
      {user.roles.includes('company_member') ? (
        <div className="mb-4 rounded-control border border-border bg-surface-2 px-4 py-3 text-sm leading-6">
          <span className="font-medium text-text-strong">{ROLE_LABELS.company_member}</span>
          {user.company ? <> · {user.company.name}</> : null}
          <span className="block text-muted">نقش شرکت با عضویت در شرکت می‌آید و این‌جا تغییر نمی‌کند.</span>
        </div>
      ) : null}
      <RolePicker value={roles} onChange={(r) => { setRoles(r); s.setSaved(false); }} canPrivileged={editable && rights.permissions && !isDemoLoginId(user.mobile)} canSuper={editable && rights.superActor && !isDemoLoginId(user.mobile)} />
      {editable ? null : (
        <ReadOnlyNote>
          {rights.self ? 'نقش‌های خودتان را نمی‌توانید تغییر دهید؛ مدیر دیگری باید این کار را بکند.' : 'برای تغییر نقش‌های این حساب مجوز ندارید.'}
        </ReadOnlyNote>
      )}
      {losesAdmin ? <Alert tone="warning" className="mt-4" title="با برداشتن نقش مدیر، پروفایل‌های مجوز این حساب هم برداشته می‌شوند." /> : null}
      {s.error ? <Alert tone="danger" className="mt-4" title={s.error} /> : null}
      {editable ? (
        <div className="mt-5 flex items-center gap-3">
          <Button variant="secondary" loading={s.busy} disabled={!dirty} onClick={() => s.save({ roles })}>ذخیره‌ی نقش‌ها</Button>
          <Saved show={s.saved && !dirty} />
        </div>
      ) : null}
    </SectionCard>
  );
}

// ── Admin permissions ─────────────────────────────────────────────────────
export function PermissionsSection({ user, profiles, rights }: { user: AdminUserDetail; profiles: PermissionProfileView[]; rights: EditRights }) {
  const initial = user.profiles.map((p) => p.id);
  const [chosen, setChosen] = useState<string[]>(initial);
  const s = useSave<{ profileIds: string[] }>(`/admin/users/${user.id}/profiles`, 'PUT');
  if (user.roles.includes('super_admin')) {
    return (
      <SectionCard title="دسترسی‌های پنل ادمین" id="permissions">
        <Alert tone="info" title="مدیر کل همه‌ی بخش‌ها و اقدام‌های حساس پنل ادمین را دارد و پروفایل مجوز لازم ندارد." />
      </SectionCard>
    );
  }
  if (!user.roles.includes('admin')) return null;
  const editable = !rights.self && rights.permissions;
  const dirty = [...chosen].sort().join() !== [...initial].sort().join();
  return (
    <SectionCard
      title="دسترسی‌های پنل ادمین"
      id="permissions"
      description={<>دسترسی از جمع پروفایل‌های انتخاب‌شده می‌آید. پروفایل‌ها را در <Link href={PROFILES_BASE} className="text-link hover:underline">پروفایل‌های مجوز</Link> تعریف کنید.</>}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-text-strong">پروفایل‌ها</legend>
        <div className="flex flex-wrap gap-2">
          {profiles.map((p) => {
            const on = chosen.includes(p.id);
            return (
              <label key={p.id} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition-colors ${on ? 'border-primary bg-primary-soft font-medium text-text-strong' : 'border-border-strong text-muted hover:border-link'} ${editable ? '' : 'cursor-not-allowed opacity-70'}`}>
                <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={on} disabled={!editable} onChange={() => { setChosen(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id]); s.setSaved(false); }} />
                {p.name}
              </label>
            );
          })}
        </div>
      </fieldset>
      {editable ? null : <ReadOnlyNote>{rights.self ? 'مجوزهای خودتان را نمی‌توانید تغییر دهید.' : 'تغییر پروفایل‌های مجوز، مجوز «تغییر نقش مدیر و مجوزها» می‌خواهد.'}</ReadOnlyNote>}
      {s.error ? <Alert tone="danger" className="mt-4" title={s.error} /> : null}
      {editable ? (
        <div className="mt-4 flex items-center gap-3">
          <Button variant="secondary" loading={s.busy} disabled={!dirty} onClick={() => s.save({ profileIds: chosen })}>ذخیره‌ی پروفایل‌ها</Button>
          <Saved show={s.saved && !dirty} />
        </div>
      ) : null}
      <div className="mt-6 border-t border-border pt-5">
        <h3 className="mb-3 text-sm font-medium text-text-strong">دسترسی فعلی</h3>
        {user.permissions.length ? (
          <PermissionMatrix value={user.permissions} caption={`دسترسی‌های ${user.fullName}`} />
        ) : (
          <p className="text-sm text-muted">هیچ پروفایلی ندارد؛ در پنل ادمین فقط داشبورد را می‌بیند.</p>
        )}
      </div>
    </SectionCard>
  );
}

/** Credentials are provisioned in the verified administrator session, never embedded in seed data. */
export function DemoPasswordSection({ user, rights }: { user: AdminUserDetail; rights: EditRights }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const s = useSave<{ password: string }>(`/admin/users/${user.id}/demo-password`, 'PUT');
  if (!rights.superActor || !rights.permissions || rights.self || user.status === 'archived' ||
      !isDemoLoginId(user.mobile) || user.roles.some(r => PRIVILEGED_ROLES.includes(r))) return null;
  async function submit(e: FormEvent) {
    e.preventDefault(); setLocalError(null);
    const parsed = demoPasswordSchema.safeParse({ password });
    if (!parsed.success) { setLocalError(parsed.error.issues[0]?.message ?? 'رمز معتبر نیست.'); return; }
    if (password !== confirm) { setLocalError('تکرار رمز یکسان نیست.'); return; }
    await s.save(parsed.data);
    setPassword(''); setConfirm('');
  }
  return (
    <SectionCard title="ورود آزمایشی با رمز عبور" description="با تعیین رمز اختصاصی، حساب فعال می‌شود و نشست‌های قبلی پایان می‌یابند. رمز دست‌کم ۸ نویسه باشد. از رمز اختصاصی و متنوع استفاده کنید." id="demo-login">
      <form className="space-y-4" onSubmit={submit}>
        <PasswordField id="demo-new-password" label="رمز عبور آزمایشی" value={password} onChange={setPassword} disabled={s.busy} />
        <PasswordField id="demo-confirm-password" label="تکرار رمز عبور" value={confirm} onChange={setConfirm} disabled={s.busy} />
        {localError || s.error ? <Alert tone="danger" title={localError ?? s.error ?? ''} /> : null}
        <div className="flex items-center gap-3">
          <Button type="submit" variant="secondary" loading={s.busy}>تعیین رمز و فعال‌سازی</Button><Saved show={s.saved} />
        </div>
      </form>
      <p className="mt-4 text-sm leading-6 text-muted">برای ورود با شناسهٔ <code dir="ltr">{user.mobile}</code>، صفحهٔ <Link href="/login?demo=1" className="text-link hover:underline">ورود آزمایشی</Link> را در پنجرهٔ خصوصی مرورگر باز کنید.</p>
    </SectionCard>
  );
}

// ── Status ────────────────────────────────────────────────────────────────
const STATUS_ACTIONS: Record<UserStatus, { to: UserStatus; label: string; icon: ReactNode; confirm: string; danger?: boolean }[]> = {
  active: [
    { to: 'inactive', label: 'غیرفعال کردن', icon: <Power aria-hidden />, confirm: 'کاربر از همه‌ی دستگاه‌ها خارج می‌شود و تا فعال شدن دوباره نمی‌تواند وارد شود. داده‌هایش می‌ماند.', danger: true },
    { to: 'archived', label: 'بایگانی', icon: <Archive aria-hidden />, confirm: 'حساب از استفاده خارج می‌شود اما همه‌ی سوابقش نگه داشته می‌شود. کاربر خارج می‌شود و نمی‌تواند وارد شود.' },
  ],
  inactive: [
    { to: 'active', label: 'فعال کردن', icon: <RotateCcw aria-hidden />, confirm: 'کاربر دوباره می‌تواند با کد پیامکی وارد شود.' },
    { to: 'archived', label: 'بایگانی', icon: <Archive aria-hidden />, confirm: 'حساب بایگانی می‌شود و سوابقش می‌ماند.' },
  ],
  archived: [{ to: 'active', label: 'بازگرداندن از بایگانی', icon: <RotateCcw aria-hidden />, confirm: 'حساب دوباره فعال می‌شود و کاربر می‌تواند وارد شود.' }],
};

export function StatusSection({ user, rights }: { user: AdminUserDetail; rights: EditRights }) {
  const [pending, setPending] = useState<(typeof STATUS_ACTIONS)[UserStatus][number] | null>(null);
  const s = useSave<{ status: UserStatus }>(`/admin/users/${user.id}/status`, 'PUT');
  const editable = !rights.self && canEditTarget(rights, user);
  return (
    <SectionCard title="وضعیت حساب" id="status">
      <div className="text-[15px]">
        وضعیت فعلی: <span className="font-semibold text-text-strong">{USER_STATUS_LABELS[user.status]}</span>
      </div>
      {editable ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {STATUS_ACTIONS[user.status].filter(a => a.to !== 'active' || !user.mobile.startsWith('demo-user-')).map((a) => (
            <Button key={a.to} variant={a.danger ? "destructive" : "secondary"} onClick={() => setPending(a)}>
              {a.icon}
              {a.label}
            </Button>
          ))}
        </div>
      ) : (
        <ReadOnlyNote>{rights.self ? 'وضعیت حساب خودتان را نمی‌توانید تغییر دهید.' : 'برای تغییر وضعیت این حساب مجوز ندارید.'}</ReadOnlyNote>
      )}
      {s.error ? <Alert tone="danger" className="mt-4" title={s.error} /> : null}
      <p className="mt-4 text-[13px] leading-6 text-muted">حساب‌ها حذف نمی‌شوند؛ غیرفعال یا بایگانی می‌شوند تا سوابق بماند.</p>
      <Dialog
        open={!!pending}
        onClose={() => setPending(null)}
        title={pending ? `${pending.label}: ${user.fullName}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>انصراف</Button>
            <Button
              variant={pending?.danger ? 'destructive' : 'accent'}
              loading={s.busy}
              onClick={async () => {
                if (!pending) return;
                await s.save({ status: pending.to });
                setPending(null);
              }}
            >
              {pending?.label}
            </Button>
          </>
        }
      >
        {pending?.confirm}
      </Dialog>
    </SectionCard>
  );
}
