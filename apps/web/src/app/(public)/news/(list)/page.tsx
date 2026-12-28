import { ARTICLE_TYPE_LABEL, ARTICLE_TYPES, type ArticleType } from '@radar/contracts';
import { cn, StatePanel } from '@radar/ui';
import { ChevronLeft, ChevronRight, CloudOff, Newspaper } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArticleCard } from '@/components/site/article-card';
import { FilterChips } from '@/components/site/filter-chips';
import { SectionHero } from '@/components/site/section-hero';
import { formatNumber } from '@/lib/format';
import { pageMetadata } from '@/lib/page-metadata';
import { getArticles } from '@/lib/server-api';

const DESCRIPTION = 'تازه‌ترین خبرهای رادار و یادداشت‌های آموزشی درباره‌ی صادرات.';
type Search = Promise<{ type?: string; page?: string }>;

const parse = (s: Awaited<Search>) => ({
  type: (ARTICLE_TYPES as readonly string[]).includes(s.type ?? '') ? (s.type as ArticleType) : null,
  page: Math.max(Number.parseInt(s.page ?? '1', 10) || 1, 1),
});
const href = (type: ArticleType | null, page = 1) => {
  const q = new URLSearchParams();
  if (type) q.set('type', type);
  if (page > 1) q.set('page', String(page));
  return q.size ? `/news?${q}` : '/news';
};

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const { type, page } = parse(await searchParams);
  // Filtered and paged lists point search engines at the canonical first page of their filter.
  const meta = pageMetadata({ title: 'اخبار و بلاگ', description: DESCRIPTION, path: href(type) });
  return page > 1 ? { ...meta, robots: { index: false, follow: true } } : meta;
}

/** Public Website › News & Blog (checkpoint 2.3). */
export default async function NewsPage({ searchParams }: { searchParams: Search }) {
  const { type, page } = parse(await searchParams);
  const data = await getArticles(type, page);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <SectionHero page="news" title="اخبار و بلاگ">{DESCRIPTION}</SectionHero>
      <div className="mx-auto max-w-[1200px] px-5 pt-12 md:px-8 md:pt-16">
        <FilterChips label="نوع مطلب" items={[{ href: href(null), label: 'همه', active: !type }, ...ARTICLE_TYPES.map((t) => ({ href: href(t), label: t === 'news' ? 'اخبار' : ARTICLE_TYPE_LABEL[t], active: type === t }))]} />
        <div className="mt-8">
          {data === null ? (
            <div className="rounded-hero border border-border bg-surface">
              <StatePanel tone="danger" icon={<CloudOff />} title="مطالب الان در دسترس نیست" description="چند دقیقه‌ی دیگر دوباره سر بزنید." />
            </div>
          ) : data.items.length === 0 ? (
            <div className="rounded-hero border border-dashed border-border-strong bg-surface">
              <StatePanel
                icon={<Newspaper />}
                title={page > 1 ? 'این صفحه مطلبی ندارد' : 'هنوز مطلبی منتشر نشده است'}
                description={page > 1 ? 'به صفحه‌ی اول برگردید.' : 'خبرها و یادداشت‌ها پس از انتشار همین‌جا نمایش داده می‌شوند.'}
                action={page > 1 ? <Link href={href(type)} className="font-semibold text-link hover:underline">صفحه‌ی اول</Link> : undefined}
              />
            </div>
          ) : (
            <>
              <ul aria-label="مطالب" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.items.map((a) => <li key={a.id}><ArticleCard a={a} /></li>)}
              </ul>
              {pages > 1 ? <Pager page={page} pages={pages} type={type} /> : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function Pager({ page, pages, type }: { page: number; pages: number; type: ArticleType | null }) {
  const cls = 'inline-flex h-11 items-center gap-1.5 rounded-control border border-border bg-surface px-4 text-[14.5px] font-medium hover:border-border-strong';
  return (
    <nav aria-label="صفحه‌بندی" className="mt-10 flex items-center justify-between gap-4">
      {page > 1 ? <Link href={href(type, page - 1)} rel="prev" className={cls}><ChevronRight className="site-glyph size-4" aria-hidden /> قبلی</Link> : <span />}
      <span className="text-sm text-muted">{`صفحه‌ی ${formatNumber(page)} از ${formatNumber(pages)}`}</span>
      {page < pages ? <Link href={href(type, page + 1)} rel="next" className={cn(cls)}>بعدی <ChevronLeft className="site-glyph size-4" aria-hidden /></Link> : <span />}
    </nav>
  );
}
