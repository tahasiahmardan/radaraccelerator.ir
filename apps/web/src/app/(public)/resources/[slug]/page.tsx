import { RESOURCE_KIND_LABEL } from '@radar/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PageHero } from '@/components/site/page-hero';
import { RichText } from '@/components/site/rich-text';
import { pageMetadata } from '@/lib/page-metadata';
import { getResources } from '@/lib/server-api';
import { lessons } from '../lessons';

type Props = { params: Promise<{ slug: string }> };

// Match only known local lessons, never derive a filesystem path from a request.
// Archived or redirected cards must also disappear from the public detail route.
const load = cache(async (slug: string) => {
  const lesson = lessons.get(slug);
  if (!lesson) notFound();
  const resources = await getResources(null);
  if (resources === null) throw new Error('Public resources are unavailable');
  const item = resources.find((r) => r.href === `/resources/${slug}`);
  if (!item) notFound();
  const worksheet = lesson.worksheet && resources.find((r) => r.kind === 'file' && r.href === lesson.worksheet);
  return { item, lesson, worksheet };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { item } = await load((await params).slug);
  return pageMetadata({ title: item.title, description: item.summary, path: item.href, type: 'article' });
}

export default async function ResourcePage({ params }: Props) {
  const { item, lesson, worksheet } = await load((await params).slug);
  const kind = RESOURCE_KIND_LABEL[item.kind];
  const back = `/resources?kind=${item.kind}`;
  return (
    <>
      <PageHero
        crumbs={[{ href: '/', label: 'خانه' }, { href: '/resources', label: 'منابع و محتوا' }, { href: back, label: kind }, { label: item.title }]}
        title={item.title}
      >
        {item.summary}
      </PageHero>
      <article className="mx-auto max-w-[760px] px-5 pt-12 md:px-8 md:pt-16">
        {lesson.video ? (
          <figure className="mb-8">
            <video controls playsInline preload="metadata" width={1280} height={720} src={lesson.video} aria-label={item.title} className="aspect-video h-auto w-full rounded-card bg-ink-block" />
            <figcaption className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-muted">
              <span>۴۵ ثانیه، بدون صدا · متن درس در ادامه آمده است.</span>
              <a className="font-semibold text-link hover:underline" href={lesson.video} download>دانلود ویدیو (MP4)</a>
            </figcaption>
          </figure>
        ) : null}
        <RichText source={lesson.body} />
        {worksheet ? (
          <a className="mt-8 block rounded-card border border-border bg-surface p-5 font-semibold text-link hover:underline" href={worksheet.href} download>
            دانلود {worksheet.title} (PDF)
          </a>
        ) : null}
        <Link href={back} className="mt-10 inline-flex min-h-11 items-center font-semibold text-link hover:underline">
          بازگشت به فهرست {kind}‌ها
        </Link>
      </article>
    </>
  );
}
