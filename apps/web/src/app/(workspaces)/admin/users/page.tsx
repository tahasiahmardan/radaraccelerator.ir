import { buttonVariants, Card } from '@radar/ui';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { UsersSectionHeader, USERS_BASE } from '@/components/admin/users/bits';
import { UserFilters } from '@/components/admin/users/user-filters';
import { UserList } from '@/components/admin/users/user-list';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatNumber } from '@/lib/format';
import { getAdminUsers } from '@/lib/server-api';

export const metadata: Metadata = { title: 'کاربران و دسترسی‌ها' };

type Search = { q?: string; role?: string; status?: string; page?: string };

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { me } = await requireModule('admin', 'admin.users');
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const query = new URLSearchParams();
  for (const k of ['q', 'role', 'status'] as const) if (sp[k]) query.set(k, sp[k]!);
  if (page > 1) query.set('page', String(page));
  const data = await getAdminUsers({ q: sp.q, role: sp.role, status: sp.status, page }).catch(() => null);
  const canManage = me.adminPermissions.includes('users.manage');
  return (
    <div className="space-y-6">
      <UsersSectionHeader
        title="کاربران و دسترسی‌ها"
        subtitle={data ? `${formatNumber(data.counts.all)} کاربر، ${formatNumber(data.counts.admins)} مدیر` : undefined}
        current="users"
        actions={canManage ? <Link href={`${USERS_BASE}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> کاربر جدید</Link> : null}
      />
      <Card className="min-w-0 overflow-hidden p-0">
        <UserFilters />
        <div className="border-t border-border">
          {data ? (
            <UserList data={data} query={query} />
          ) : (
            <div role="alert" className="px-6 py-14 text-center">
              <div className="font-semibold text-text-strong">فهرست کاربران بارگذاری نشد</div>
              <p className="mt-1 text-sm text-muted">اتصال یا فیلترها را بررسی کنید و صفحه را دوباره باز کنید.</p>
              <Link href={USERS_BASE} className={`${buttonVariants({ variant: 'secondary', size: 'sm' })} mt-4`}>بارگذاری دوباره</Link>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
