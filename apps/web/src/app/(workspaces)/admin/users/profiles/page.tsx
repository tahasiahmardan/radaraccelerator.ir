import { PERMISSION_AREAS } from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card } from '@radar/ui';
import { ChevronLeft, Plus, ShieldCheck, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PROFILES_BASE, UsersSectionHeader } from '@/components/admin/users/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatNumber } from '@/lib/format';
import { getPermissionProfiles } from '@/lib/server-api';

export const metadata: Metadata = { title: 'پروفایل‌های مجوز' };

/** Area labels a profile reaches, with its highest level, e.g. «مالی و پرداخت‌ها (مدیریت)». */
function summary(perms: readonly string[]) {
  return PERMISSION_AREAS.flatMap((a) => {
    const levels = Object.entries(a.levels).filter(([, l]) => perms.includes(l!.permission));
    if (!levels.length) return [];
    const top = levels.find(([k]) => k === 'sensitive') ?? levels.find(([k]) => k === 'manage') ?? levels[0]!;
    return [{ area: a.label, level: top[1]!.label }];
  });
}

export default async function ProfilesPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { me } = await requireModule('admin', 'admin.users');
  const { saved } = await searchParams;
  const profiles = await getPermissionProfiles().catch(() => null);
  const canEdit = me.adminPermissions.includes('users.permissions');
  return (
    <div className="space-y-6">
      <UsersSectionHeader
        title="کاربران و دسترسی‌ها"
        subtitle="پروفایل مجوز مجموعه‌ای نام‌دار از دسترسی‌هاست. هر مدیر یک یا چند پروفایل می‌گیرد و دسترسی‌اش جمع آن‌هاست."
        current="profiles"
        actions={canEdit ? <Link href={`${PROFILES_BASE}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> پروفایل جدید</Link> : null}
      />
      {saved ? <Alert tone="success" title="پروفایل ذخیره شد" /> : null}
      {!profiles ? (
        <Card role="alert" className="px-6 py-14 text-center">
          <div className="font-semibold text-text-strong">پروفایل‌ها بارگذاری نشد</div>
          <Link href={PROFILES_BASE} className={`${buttonVariants({ variant: 'secondary' })} mt-4`}>بارگذاری دوباره</Link>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label="پروفایل‌های مجوز">
          {profiles.map((p) => {
            const areas = summary(p.permissions);
            return (
              <li key={p.id}>
                <Link href={`${PROFILES_BASE}/${p.id}`} className="group flex h-full flex-col rounded-card border border-border bg-surface p-5 shadow-card transition-colors hover:border-primary/60">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-link"><ShieldCheck className="size-5" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-text-strong">{p.name}</span>
                        {p.system ? <Badge>پیش‌فرض</Badge> : null}
                      </div>
                      {p.description ? <p className="mt-0.5 text-sm leading-6 text-muted">{p.description}</p> : null}
                    </div>
                    <ChevronLeft className="mt-1 size-4 text-muted transition-transform group-hover:-translate-x-0.5" aria-hidden />
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="بخش‌ها">
                    {areas.map((a) => (
                      <li key={a.area} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-text">
                        {a.area} <span className="text-muted">({a.level})</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex items-center gap-1.5 pt-4 text-[13px] text-muted">
                    <Users className="size-4" aria-hidden />
                    {p.holders ? `${formatNumber(p.holders)} مدیر` : 'به هیچ مدیری داده نشده'}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
