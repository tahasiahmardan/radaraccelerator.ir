import { ARTICLE_TYPE_LABEL, ARTICLE_TYPES } from '@radar/contracts';
import { buttonVariants, Card } from '@radar/ui';
import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArticleImport } from '@/components/admin/content/article-import';
import { ArticleList } from '@/components/admin/content/article-list';
import { ContentHeader, FilterChips, NEWS_BASE } from '@/components/admin/content/bits';
import { SearchBox } from '@/components/admin/content/search-box';
import { requireModule } from '@/components/workspace/workspace-route';
import { getAdminArticles, getAdminMessages } from '@/lib/server-api';

export const metadata: Metadata = { title: 'اخبار و بلاگ' };

type Search = { q?: string; type?: string; status?: string; page?: string };
const STATUSES = [
  { key: 'all', label: 'همه' },
  { key: 'published', label: 'منتشرشده' },
  { key: 'scheduled', label: 'زمان‌بندی‌شده' },
  { key: 'draft', label: 'پیش‌نویس' },
  { key: 'archived', label: 'بایگانی' },
] as const;

export default async function NewsAdminPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { me } = await requireModule('admin', 'admin.content');
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const query = new URLSearchParams();
  for (const k of ['q', 'type', 'status'] as const) if (sp[k]) query.set(k, sp[k]!);
  if (page > 1) query.set('page', String(page));
  const [data, inbox] = await Promise.all([getAdminArticles({ q: sp.q, type: sp.type, status: sp.status, page }).catch(() => null), getAdminMessages({}).catch(() => null)]);
  const href = (k: string, v: string) => {
    const next = new URLSearchParams(query);
    next.delete('page');
    if (v === 'all') next.delete(k);
    else next.set(k, v);
    return next.size ? `${NEWS_BASE}?${next}` : NEWS_BASE;
  };
  const status = sp.status ?? 'all';
  const type = sp.type ?? 'all';
  return (
    <div className="space-y-6">
      <ContentHeader
        title="وب‌سایت و محتوا"
        subtitle="اخبار و یادداشت‌های بلاگ سایت. انتشار را می‌توانید برای زمانی در آینده تنظیم کنید."
        current="news"
        newMessages={inbox?.counts.new}
        actions={me.adminPermissions.includes('content.manage') ? <Link href={`${NEWS_BASE}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> مطلب تازه</Link> : null}
      />
      {me.adminPermissions.includes('content.manage') ? <ArticleImport /> : null}
      <FilterChips label="وضعیت" items={STATUSES.map((s) => ({ href: href('status', s.key), label: s.label, count: data?.counts[s.key], current: status === s.key }))} />
      <Card className="min-w-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SearchBox label="جست‌وجوی مطلب" placeholder="عنوان، نشانی یا برچسب" />
          <nav aria-label="نوع" className="flex gap-1 rounded-control border border-border p-1">
            {[{ key: 'all', label: 'همه' }, ...ARTICLE_TYPES.map((t) => ({ key: t, label: ARTICLE_TYPE_LABEL[t] }))].map((t) => (
              <Link
                key={t.key}
                href={href('type', t.key)}
                aria-current={type === t.key ? 'true' : undefined}
                className={`inline-flex min-h-9 items-center rounded-[8px] px-3 text-sm font-medium ${type === t.key ? 'bg-surface-2 text-text-strong' : 'text-muted hover:text-text-strong'}`}
              >
                {t.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="border-t border-border">
          {data ? (
            <ArticleList data={data} query={query} />
          ) : (
            <div role="alert" className="px-6 py-14 text-center">
              <div className="font-semibold text-text-strong">فهرست مطالب بارگذاری نشد</div>
              <p className="mt-1 text-sm text-muted">اتصال یا فیلترها را بررسی کنید و صفحه را دوباره باز کنید.</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
