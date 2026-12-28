'use client';

import { PERMISSION_AREAS, permissionProfileSchema, type AdminPermission, type PermissionProfileView } from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Textarea } from '@radar/ui';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { PROFILES_BASE } from './bits';
import { PermissionMatrix } from './permission-matrix';

const SENSITIVE = PERMISSION_AREAS.flatMap((a) => [...(a.levels.sensitive ? [a.levels.sensitive] : []), ...(a.extra ?? [])].map((l) => `${a.label}: ${l.label}`));

/** Create or edit a permission profile. Read-only for admins without users.permissions. */
export function ProfileEditor({ profile, editable }: { profile: PermissionProfileView | null; editable: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(profile?.name ?? '');
  const [description, setDescription] = useState(profile?.description ?? '');
  const [permissions, setPermissions] = useState<AdminPermission[]>(profile?.permissions ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = permissionProfileSchema.safeParse({ name, description, permissions });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[String(i.path[0])] ??= i.message;
      setErrors(errs);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (profile) {
        await api(`/admin/permission-profiles/${profile.id}`, { method: 'PUT', body: { name, description, permissions, expectedUpdatedAt: profile.updatedAt } });
      } else {
        await api('/admin/permission-profiles', { method: 'POST', body: { name, description, permissions } });
      }
      router.push(`${PROFILES_BASE}?saved=1`);
      router.refresh();
    } catch (err) {
      const e2 = err as ClientApiError;
      const known = Object.fromEntries(Object.entries(e2.fields ?? {}).filter(([k]) => ['name', 'description', 'permissions'].includes(k)));
      if (Object.keys(known).length) setErrors(known);
      else setError(e2.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="space-y-6 p-5 md:p-7">
        <div className="grid gap-5 md:grid-cols-2">
          <Field id="name" label="نام پروفایل" error={errors.name} required>
            <Input id="name" value={name} disabled={!editable} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name || undefined} aria-describedby={errors.name ? 'name-error' : undefined} />
          </Field>
          <Field id="description" label="توضیح" optional error={errors.description}>
            <Textarea id="description" rows={1} className="min-h-[var(--control-h)]" value={description} disabled={!editable} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>
        <div>
          <h2 className="text-lg font-semibold">مجوزها</h2>
          <p className="mt-1 text-sm text-muted">«مدیریت» و «اقدام حساس» دیدن همان بخش را هم شامل می‌شوند.</p>
          <div className="mt-4">
            <PermissionMatrix value={permissions} onChange={editable ? setPermissions : undefined} caption="مجوزهای این پروفایل" />
          </div>
          {errors.permissions ? <p className="mt-2 text-[13px] text-danger">{errors.permissions}</p> : null}
        </div>
        {error ? <Alert tone="danger" title={error} /> : null}
        {editable ? (
          <div className="flex flex-wrap gap-2 border-t border-border pt-5">
            <Button variant="accent" type="submit" loading={busy}>{profile ? 'ذخیره‌ی تغییرات' : 'ساخت پروفایل'}</Button>
            <Button type="button" variant="ghost" onClick={() => router.push(PROFILES_BASE)}>انصراف</Button>
          </div>
        ) : null}
      </Card>
      <aside className="space-y-4">
        {profile ? (
          <Card className="p-5 text-sm leading-7">
            <div className="font-semibold text-text-strong">چه کسانی این پروفایل را دارند</div>
            <p className="text-muted">{profile.holders ? `${profile.holders.toLocaleString('fa-IR')} مدیر. تغییر مجوزها از همین لحظه برای همه‌ی آن‌ها اعمال می‌شود.` : 'هنوز به هیچ مدیری داده نشده است.'}</p>
          </Card>
        ) : null}
        <Card className="p-5 text-sm leading-7">
          <div className="font-semibold text-text-strong">اقدام‌های حساس</div>
          <ul className="mt-1 list-disc ps-5 text-muted marker:text-border-strong">
            {SENSITIVE.map((s) => <li key={s}>{s}</li>)}
          </ul>
          <p className="mt-2 text-muted">این‌ها جدا از «مدیریت» داده می‌شوند و همه‌ی تغییرات در گزارش رویدادها ثبت می‌شود.</p>
        </Card>
      </aside>
    </form>
  );
}
