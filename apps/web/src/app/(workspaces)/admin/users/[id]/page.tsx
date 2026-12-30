import { ROLE_LABELS } from '@radar/contracts';
import { Alert, Avatar, Card } from '@radar/ui';
import { CalendarDays, Clock, Mail, Smartphone } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ActivityList } from '@/components/admin/users/activity-list';
import { BackLink, StatusBadge, USERS_BASE } from '@/components/admin/users/bits';
import { canEditTarget, type EditRights } from '@/components/admin/users/rights';
import { AccountSection, DemoPasswordSection, PermissionsSection, RolesSection, StatusSection } from '@/components/admin/users/user-sections';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatJalaliDate, formatSince, toPersianDigits } from '@/lib/format';
import { getAdminUser, getPermissionProfiles } from '@/lib/server-api';

export const metadata: Metadata = { title: 'کاربر' };

export default async function AdminUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { me } = await requireModule('admin', 'admin.users');
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  const [user, profiles] = await Promise.all([getAdminUser(id), getPermissionProfiles().catch(() => [])]);
  if (!user) notFound();
  const rights: EditRights = {
    self: me.id === user.id,
    manage: me.adminPermissions.includes('users.manage'),
    permissions: me.adminPermissions.includes('users.permissions'),
    superActor: me.roles.includes('super_admin'),
  };
  const facts = [
    { icon: Smartphone, label: user.mobile.startsWith('demo-user-') ? 'شناسهٔ آزمایشی' : 'موبایل', value: <span dir="ltr">{user.mobile.startsWith('demo-user-') ? user.mobile : toPersianDigits(user.mobile)}</span> },
    { icon: Mail, label: 'ایمیل', value: user.email ? <span dir="ltr">{user.email}</span> : 'ثبت نشده' },
    { icon: CalendarDays, label: 'عضویت', value: formatJalaliDate(new Date(user.createdAt), { dateStyle: 'medium' }) },
    { icon: Clock, label: 'آخرین ورود', value: user.lastSeenAt ? formatSince(new Date(user.lastSeenAt)) : 'هنوز وارد نشده' },
  ];
  return (
    <div className="space-y-6">
      <BackLink href={USERS_BASE}>کاربران و دسترسی‌ها</BackLink>
      {created ? <Alert tone="success" title="حساب ساخته شد">{user.fullName} حالا می‌تواند با شماره‌ی موبایلش و کد پیامکی وارد شود.</Alert> : null}
      <Card className="p-5 md:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={user.fullName} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold md:text-[28px]">{user.fullName}</h1>
              <StatusBadge status={user.status} />
              {rights.self ? <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">حساب شما</span> : null}
            </div>
            <div className="mt-1 text-muted">{user.roles.length ? user.roles.map((r) => ROLE_LABELS[r]).join('، ') : 'بدون نقش'}</div>
          </div>
        </div>
        <dl className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="flex items-start gap-3">
              <f.icon className="mt-0.5 size-[18px] shrink-0 text-muted" aria-hidden />
              <div className="min-w-0">
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="truncate text-[15px] text-text-strong">{f.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </Card>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <AccountSection user={user} editable={canEditTarget(rights, user)} />
          <DemoPasswordSection user={user} rights={rights} />
          <RolesSection user={user} rights={rights} />
          <PermissionsSection user={user} profiles={profiles} rights={rights} />
        </div>
        <div className="space-y-6">
          <StatusSection user={user} rights={rights} />
          <Card className="p-5 md:p-6">
            <h2 className="text-lg font-semibold">فعالیت اخیر</h2>
            <p className="mt-1 text-sm text-muted">ورودها و تغییرات این حساب، از گزارش رویدادها.</p>
            <div className="mt-5">
              <ActivityList items={user.activity} userName={user.fullName} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
