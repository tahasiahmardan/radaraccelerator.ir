import type { HomeContent, PublicProgram } from '@radar/contracts';
import { buttonVariants, Card, ChevronMark, cn } from '@radar/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { HomeFaq } from '@/components/site/home/home-faq';
import { ctaLabel } from '@/components/site/cta-label';
import { CtaBand } from '@/components/site/cta-band';
import { OfferingIconView } from '@/components/site/home/offering-icon';
import { ProgramCards } from '@/components/site/programs/program-cards';
import { getBranding, getHomeContent, getPublicPrograms } from '@/lib/server-api';
import { jsonLd } from '@/lib/page-metadata';
import { siteUrl } from '@/lib/site-url';

export async function generateMetadata(): Promise<Metadata> {
  const [{ content }, brand] = await Promise.all([getHomeContent(), getBranding()]);
  const url = siteUrl();
  return {
    title: { absolute: content.seo.title },
    description: content.seo.description,
    ...(url ? { metadataBase: url, alternates: { canonical: '/' } } : {}),
    openGraph: { type: 'website', locale: 'fa_IR', siteName: brand?.name ?? 'رادار', title: content.seo.title, description: content.seo.description, ...(url ? { url: '/' } : {}) },
    twitter: { card: 'summary', title: content.seo.title, description: content.seo.description },
  };
}

// Keep the cards available for a future launch. The hero still uses the open program badge.
const SHOW_HOME_PROGRAMS = false;

/** Real home page (checkpoint 2.1). Copy comes from the CMS block "home", programs from the programs module. */
export default async function HomePage() {
  const [{ content, faq }, programs, brand] = await Promise.all([getHomeContent(), getPublicPrograms(), getBranding()]);
  const open = programs?.find((p) => p.applicationOpen) ?? null;
  return (
    <>
      <StructuredData name={brand?.name ?? 'رادار'} tagline={brand?.tagline ?? null} />
      <Hero content={content} open={open} />
      <Offerings content={content} />
      {SHOW_HOME_PROGRAMS && (
        <section aria-labelledby="programs-title" className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="programs-title" className="text-[26px] font-black md:text-[34px]">{content.programs.title}</h2>
            <Link href="/programs" className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-link hover:underline">همه‌ی برنامه‌ها <ArrowLeft className="size-4" aria-hidden /></Link>
          </div>
          <div className="mt-8"><ProgramCards programs={programs} emptyText={content.programs.empty} /></div>
        </section>
      )}
      {faq.length ? <Faq content={content} faq={faq} /> : null}
      <Closing content={content} />
    </>
  );
}

function Hero({ content, open }: { content: HomeContent; open: PublicProgram | null }) {
  const { hero, journey } = content;
  // A live call for applications outranks the editor's badge: it is always true.
  const badge = open ? `ثبت‌نام «${open.title}» باز است` : hero.badge;
  return (
    <section aria-labelledby="hero-title" className="px-3 pt-3 md:px-5 md:pt-5">
      <div className="relative mx-auto max-w-[1360px] overflow-hidden rounded-hero bg-primary text-black">
        <div className="relative mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-5 py-14 md:px-8 md:py-24 lg:grid-cols-[1.25fr_1fr]">
          <div className="min-w-0">
            {badge ? (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-black px-3 py-1 text-[13px] font-semibold text-white">
                <ChevronMark className="size-3.5 shrink-0 text-accent" />
                <span className="truncate">{badge}</span>
              </span>
            ) : null}
            <h1 id="hero-title" className="mt-6 text-balance text-[38px] font-black leading-[1.2] text-black md:text-[62px]">{hero.title}</h1>
            <p className="mt-5 max-w-[48ch] text-[17px] leading-9 text-black/80">{hero.subtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={hero.primaryCta.href} className={cn(buttonVariants({ size: 'lg', variant: 'ink' }), 'bg-black text-white hover:bg-black/85', hero.primaryCta.href === '/contact' && 'font-normal')}>
                {ctaLabel(hero.primaryCta)} <ArrowLeft aria-hidden />
              </Link>
              {hero.secondaryCta ? (
                <Link href={hero.secondaryCta.href} className={cn(buttonVariants({ size: 'lg', variant: 'ink-outline' }), 'border-black text-black hover:bg-black hover:text-white', hero.secondaryCta.href === '/contact' && 'font-normal')}>
                  {ctaLabel(hero.secondaryCta)}
                </Link>
              ) : null}
            </div>
          </div>
          <Card className="border-0 bg-white/90 p-6 text-black shadow-pop backdrop-blur md:p-7">
            <h2 className="text-sm font-semibold text-black">{journey.title}</h2>
            <ol className="mt-5 space-y-4">
              {journey.steps.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-black text-sm font-bold text-white tabular">{(i + 1).toLocaleString('fa-IR')}</span>
                  <div className="min-w-0 pt-1">
                    <div className="font-semibold leading-6 text-black">{s.title}</div>
                    <p className="mt-0.5 text-[13.5px] leading-6 text-black/60">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </section>
  );
}

function Offerings({ content }: { content: HomeContent }) {
  const { offerings } = content;
  const cols = offerings.items.length % 3 === 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-4';
  return (
    <section aria-labelledby="offerings-title" className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
      <h2 id="offerings-title" className="flex items-center gap-2 text-[26px] font-black md:text-[34px]"><ChevronMark className="size-6 shrink-0 text-accent" /> {offerings.title}</h2>
      <ul className={cn('mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2', cols)}>
        {offerings.items.map((o) => (
          <li key={o.title}>
            <Card className="h-full p-6">
              <span className="flex size-11 items-center justify-center rounded-[12px] bg-primary-soft text-link"><OfferingIconView name={o.icon} className="size-5" /></span>
              <h3 className="mt-5 text-lg font-bold">{o.title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-muted">{o.text}</p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Faq({ content, faq }: { content: HomeContent; faq: { id: string; question: string; answer: string }[] }) {
  return (
    <section aria-labelledby="faq-title" className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
      <div className="grid grid-cols-1 gap-8 rounded-hero border border-border bg-surface p-6 md:grid-cols-[1fr_1.4fr] md:gap-10 md:p-10">
        <div>
          <h2 id="faq-title" className="text-[26px] font-black md:text-[30px]">{content.faq.title}</h2>
          {content.faq.subtitle ? <p className="mt-3 leading-8 text-muted">{content.faq.subtitle}</p> : null}
          <Link href="/faq" className="mt-5 inline-flex min-h-10 items-center gap-1.5 font-semibold text-link hover:underline">همه‌ی سؤال‌ها <ArrowLeft className="size-4" aria-hidden /></Link>
        </div>
        <HomeFaq items={faq} />
      </div>
    </section>
  );
}

function Closing({ content }: { content: HomeContent }) {
  return <CtaBand variant="home" id="closing-title" title={content.closing.title} text={content.closing.text} cta={content.closing.cta} />;
}

/** Only facts we actually have (brand name and tagline from brand settings); no invented addresses or numbers. */
function StructuredData({ name, tagline }: { name: string; tagline: string | null }) {
  const url = siteUrl()?.origin;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name,
    ...(tagline ? { description: tagline } : {}),
    ...(url ? { url } : {}),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(data)} />;
}
