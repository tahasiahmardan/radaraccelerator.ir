import { ARTICLE_TYPE_LABEL, type ArticleSummary } from '@radar/contracts';
import { Badge } from '@radar/ui';
import Link from 'next/link';
import { formatJalaliDate } from '@/lib/format';

export const articleDate = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });

/** Article cards use the uploaded cover when present, keeping text-only cards for existing articles. */
export function ArticleCard({ a, headingLevel = 2 }: { a: ArticleSummary; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Link href={`/news/${a.slug}`} className="group flex h-full flex-col rounded-card border border-border bg-surface p-6 shadow-card transition-colors duration-150 hover:border-border-strong">
      {a.coverImageUrl ? <img src={a.coverImageUrl} alt="" className="mb-4 aspect-video w-full rounded-card object-cover" loading="lazy" /> : null}
      <div className="flex items-center gap-3 text-sm text-muted">
        <Badge tone={a.type === 'news' ? 'primary' : 'accent'}>{ARTICLE_TYPE_LABEL[a.type]}</Badge>
        <time dateTime={a.publishedAt}>{articleDate(a.publishedAt)}</time>
      </div>
      <H className="mt-5 text-lg font-bold leading-8 group-hover:text-link">{a.title}</H>
      <p className="mt-2 line-clamp-3 flex-1 text-[15px] leading-7 text-muted">{a.excerpt}</p>
      <span className="mt-5 text-sm text-muted">{`${a.readingMinutes.toLocaleString('fa-IR')} دقیقه مطالعه`}</span>
    </Link>
  );
}
