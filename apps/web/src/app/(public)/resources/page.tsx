import { RESOURCE_KIND_LABEL, RESOURCE_KINDS, type ResourceKind } from '@radar/contracts';
import { Badge, StatePanel } from '@radar/ui';
import { ArrowLeft, BookOpen, CloudOff, ExternalLink, FileText, Link2, PlayCircle, ScrollText, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterChips } from '@/components/site/filter-chips';
import { SectionHero } from '@/components/site/section-hero';
import { pageMetadata } from '@/lib/page-metadata';
import { getResources } from '@/lib/server-api';

const DESCRIPTION = 'راهنماها، مقاله‌ها، ویدیوها، فایل‌ها و پیوندهای مفید برای شرکت‌های صادراتی، گردآوری‌شده در رادار.';
export const metadata: Metadata = pageMetadata({ title: 'منابع و محتوا', description: DESCRIPTION, path: '/resources' });

const ICON: Record<ResourceKind, LucideIcon> = { guide: BookOpen, article: ScrollText, video: PlayCircle, file: FileText, link: Link2 };

/** Public Website › Resources & Content (checkpoint 2.3). */
export default async function ResourcesPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const raw = (await searchParams).kind;
  const kind = (RESOURCE_KINDS as readonly string[]).includes(raw ?? '') ? (raw as ResourceKind) : null;
  const resources = await getResources(kind);
  return (
    <>
      <SectionHero page="resources" title="منابع و محتوا">{DESCRIPTION}</SectionHero>
      <div className="mx-auto max-w-[1200px] px-5 pt-12 md:px-8 md:pt-16">
        <FilterChips
          label="نوع منبع"
          items={[{ href: '/resources', label: 'همه', active: !kind }, ...RESOURCE_KINDS.map((k) => ({ href: `/resources?kind=${k}`, label: RESOURCE_KIND_LABEL[k], active: kind === k }))]}
        />
        <div className="mt-8">
          {resources === null ? (
            <div className="rounded-hero border border-border bg-surface">
              <StatePanel tone="danger" icon={<CloudOff />} title="منابع الان در دسترس نیست" description="چند دقیقه‌ی دیگر دوباره سر بزنید." />
            </div>
          ) : resources.length === 0 ? (
            <div className="rounded-hero border border-dashed border-border-strong bg-surface">
              <StatePanel
                icon={<BookOpen />}
                title={kind ? `هنوز ${RESOURCE_KIND_LABEL[kind]}ی منتشر نشده است` : 'هنوز منبعی منتشر نشده است'}
                description="منابع پس از انتشار همین‌جا نمایش داده می‌شوند."
                action={kind ? <Link href="/resources" className="font-semibold text-link hover:underline">دیدن همه‌ی منابع</Link> : undefined}
              />
            </div>
          ) : (
            <ul aria-label="منابع" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {resources.map((r) => {
                const Icon = ICON[r.kind];
                const external = r.href.startsWith('https://');
                const pdf = r.kind === 'file' && r.href.startsWith('/export-kit/') && r.href.endsWith('.pdf');
                const mediaAction = pdf ? 'دانلود PDF' : r.kind === 'video' ? 'تماشای ویدیو' : null;
                return (
                  <li key={r.id}>
                    <Link
                      href={r.href}
                      {...(pdf ? { download: true, prefetch: false } : {})}
                      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                      className="group flex h-full flex-col rounded-card border border-border bg-surface p-6 shadow-card transition-colors duration-150 hover:border-border-strong"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="site-icon flex size-11 items-center justify-center rounded-[12px] bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
                        <Badge>{RESOURCE_KIND_LABEL[r.kind]}</Badge>
                      </div>
                      <h2 className="mt-5 text-lg font-bold leading-snug">{r.title}</h2>
                      <p className="mt-2 flex-1 text-[15px] leading-7 text-muted">{r.summary}</p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-link">
                        {external ? (
                          <>باز کردن <ExternalLink className="site-glyph size-4" aria-hidden /><span className="sr-only">(در زبانه‌ی جدید)</span></>
                        ) : (
                          <>
                            {mediaAction ?? 'مشاهده'}
                            <ArrowLeft
                              className={`size-4 transition-transform group-hover:-translate-x-1 ${mediaAction ? 'site-glyph duration-200' : 'duration-300'}`}
                              aria-hidden
                            />
                          </>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
