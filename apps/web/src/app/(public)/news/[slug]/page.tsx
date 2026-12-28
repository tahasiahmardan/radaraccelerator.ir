import { ARTICLE_TYPE_LABEL } from '@radar/contracts';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ArticleCard, articleDate } from '@/components/site/article-card';
import { PageHero } from '@/components/site/page-hero';
import { RichText } from '@/components/site/rich-text';
import { jsonLd, pageMetadata } from '@/lib/page-metadata';
import { getArticle, getBranding } from '@/lib/server-api';
import { siteUrl } from '@/lib/site-url';

type Props = { params: Promise<{ slug: string }> };
const load = cache((slug: string) => getArticle(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug);
  if (!a) notFound(); // before streaming starts, so the response is a real 404
  return pageMetadata({ title: a.title, description: a.excerpt, path: `/news/${a.slug}`, type: 'article' });
}

/** Public Website › News & Blog Details (checkpoint 2.3). */
export default async function ArticlePage({ params }: Props) {
  const [a, brand] = await Promise.all([load((await params).slug), getBranding()]);
  if (!a) notFound();
  const url = siteUrl();
  const ld = {
    '@context': 'https://schema.org',
    '@type': a.type === 'news' ? 'NewsArticle' : 'BlogPosting',
    headline: a.title,
    description: a.excerpt,
    datePublished: a.publishedAt,
    dateModified: a.updatedAt,
    publisher: { '@type': 'Organization', name: brand?.name ?? 'رادار' },
    ...(url ? { mainEntityOfPage: new URL(`/news/${a.slug}`, url).href } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(ld)} />
      <PageHero
        crumbs={[{ href: '/', label: 'خانه' }, { href: '/news', label: 'اخبار و بلاگ' }, { label: a.title }]}
        title={a.title}
        meta={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-ink/70">
            <span className="rounded-full bg-on-ink/10 px-2.5 py-0.5 font-semibold text-on-ink">{ARTICLE_TYPE_LABEL[a.type]}</span>
            <time dateTime={a.publishedAt}>{articleDate(a.publishedAt)}</time>
            <span aria-hidden>·</span>
            <span>{`${a.readingMinutes.toLocaleString('fa-IR')} دقیقه مطالعه`}</span>
          </span>
        }
      >
        {a.excerpt}
      </PageHero>
      <article className="mx-auto max-w-[760px] px-5 pt-12 md:px-8 md:pt-16">
        {a.coverImageUrl ? <img src={a.coverImageUrl} alt={a.title} className="mb-8 aspect-video w-full rounded-hero object-cover" /> : null}
        <RichText source={a.body} />
        <Link href="/news" className="mt-12 inline-flex min-h-10 items-center gap-1.5 font-semibold text-link hover:underline">
          <ArrowLeft className="site-glyph size-4 rotate-180" aria-hidden /> همه‌ی اخبار و یادداشت‌ها
        </Link>
      </article>
      {a.related.length ? (
        <section aria-labelledby="related-title" className="mx-auto max-w-[1200px] px-5 pt-16 md:px-8 md:pt-20">
          <h2 id="related-title" className="text-[24px] font-black md:text-[28px]">{a.type === 'news' ? 'خبرهای دیگر' : 'یادداشت‌های دیگر'}</h2>
          <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {a.related.map((r) => <li key={r.id}><ArticleCard a={r} headingLevel={3} /></li>)}
          </ul>
        </section>
      ) : null}
    </>
  );
}
