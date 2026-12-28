import { buttonVariants, Card } from '@radar/ui';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { REPORTS_BASE, TEMPLATES_BASE } from '@/components/admin/templates/bits';
import { TemplateFilters } from '@/components/admin/templates/template-filters';
import { TemplateList } from '@/components/admin/templates/template-list';
import { BackLink } from '@/components/admin/users/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatNumber } from '@/lib/format';
import { getFormTemplates } from '@/lib/server-api';

export const metadata: Metadata = { title: 'قالب‌های فرم و ارزیابی' };

type Search = { q?: string; purpose?: string; status?: string };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { me } = await requireModule('admin', 'admin.reports');
  if (!me.adminPermissions.includes('templates.view')) notFound();
  const sp = await searchParams;
  const data = await getFormTemplates({ q: sp.q, purpose: sp.purpose, status: sp.status ?? 'active' }).catch(() => null);
  const canManage = me.adminPermissions.includes('templates.manage');
  const filtered = !!(sp.q || (sp.purpose && sp.purpose !== 'all') || (sp.status && sp.status !== 'active'));
  return (
    <div className="space-y-6">
      <BackLink href={REPORTS_BASE}>گزارش‌ها و مدیریت سیستم</BackLink>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold md:text-[28px]">قالب‌های فرم و ارزیابی</h1>
          <p className="mt-1 text-muted">
            {data ? `${formatNumber(data.counts.active)} قالب فعال. ` : ''}هر قالب با انتشار نسخه ثابت می‌شود و تغییرهای بعدی گذشته را عوض نمی‌کند.
          </p>
        </div>
        {canManage ? (
          <Link href={`${TEMPLATES_BASE}/new`} className={buttonVariants({ variant: data?.items.length ? 'accent' : 'primary' })}>
            <Plus aria-hidden /> قالب جدید
          </Link>
        ) : null}
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        <TemplateFilters counts={data?.counts ?? null} />
        <div className="border-t border-border">
          {data ? (
            <TemplateList items={data.items} filtered={filtered} canManage={canManage} />
          ) : (
            <div role="alert" className="px-6 py-14 text-center">
              <div className="font-semibold text-text-strong">فهرست قالب‌ها بارگذاری نشد</div>
              <p className="mt-1 text-sm text-muted">اتصال را بررسی کنید و صفحه را دوباره باز کنید.</p>
              <Link href={TEMPLATES_BASE} className={`${buttonVariants({ variant: 'secondary', size: 'sm' })} mt-4`}>بارگذاری دوباره</Link>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
