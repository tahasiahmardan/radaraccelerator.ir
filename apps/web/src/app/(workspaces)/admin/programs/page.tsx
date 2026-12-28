import { buttonVariants, Card } from '@radar/ui';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PROGRAMS_BASE } from '@/components/admin/programs/bits';
import { ProgramFilters } from '@/components/admin/programs/program-filters';
import { ProgramList } from '@/components/admin/programs/program-list';
import { AdminProgramsTabs } from '@/components/learning/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatNumber } from '@/lib/format';
import { getAdminPrograms } from '@/lib/server-api';

export const metadata: Metadata = { title: 'برنامه‌ها و فعالیت‌ها' };

type Search = { q?: string; status?: string; page?: string };

export default async function AdminProgramsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { me } = await requireModule('admin', 'admin.programs');
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const query = new URLSearchParams();
  for (const k of ['q', 'status'] as const) if (sp[k]) query.set(k, sp[k]!);
  if (page > 1) query.set('page', String(page));
  const data = await getAdminPrograms({ q: sp.q, status: sp.status, page }).catch(() => null);
  const canManage = me.adminPermissions.includes('programs.manage');
  const live = data ? data.counts.upcoming + data.counts.ongoing : 0;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold md:text-[28px]">برنامه‌ها و فعالیت‌ها</h1>
          {data ? (
            <p className="mt-1 text-muted">
              {formatNumber(data.counts.all)} برنامه، {formatNumber(live)} برنامه روی سایت
            </p>
          ) : null}
        </div>
        {canManage ? (
          <Link href={`${PROGRAMS_BASE}/new`} className={buttonVariants({ variant: data?.items.length ? 'accent' : 'primary' })}>
            <Plus aria-hidden /> برنامه‌ی جدید
          </Link>
        ) : null}
      </div>
      <AdminProgramsTabs active="programs" />
      <Card className="min-w-0 overflow-hidden p-0">
        <ProgramFilters counts={data?.counts ?? null} />
        <div className="border-t border-border">
          {data ? (
            <ProgramList data={data} query={query} canManage={canManage} />
          ) : (
            <div role="alert" className="px-6 py-14 text-center">
              <div className="font-semibold text-text-strong">فهرست برنامه‌ها بارگذاری نشد</div>
              <p className="mt-1 text-sm text-muted">اتصال را بررسی کنید و صفحه را دوباره باز کنید.</p>
              <Link href={PROGRAMS_BASE} className={`${buttonVariants({ variant: 'secondary', size: 'sm' })} mt-4`}>بارگذاری دوباره</Link>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
