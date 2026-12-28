import { WORKSPACE_BASE_PATH, type PublicProgramDetail } from '@radar/contracts';
import { Badge, buttonVariants, Card, cn } from '@radar/ui';
import { ArrowLeft, CalendarCheck, CalendarDays, CheckCircle2, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PageHero } from '@/components/site/page-hero';
import { programDay, programStatusLabel } from '@/components/site/programs/program-format';
import { formatNumber } from '@/lib/format';
import { getBranding, getMe, getPublicProgram } from '@/lib/server-api';
import { siteUrl } from '@/lib/site-url';

type Props = { params: Promise<{ path: string }> };
// Metadata and the page share one API call per request.
const load = cache((path: string) => getPublicProgram(path));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).path);
  if (!p) notFound(); // before streaming starts, so the response is a real 404
  const url = siteUrl();
  const description = p.summary ?? `${p.title} — ${programStatusLabel(p).label}`;
  return {
    title: p.title,
    description,
    ...(url ? { metadataBase: url, alternates: { canonical: `/programs/${p.path}` } } : {}),
    openGraph: { type: 'website', locale: 'fa_IR', title: p.title, description, ...(url ? { url: `/programs/${p.path}` } : {}) },
  };
}

/** Public Website › Program Details (checkpoint 2.2). Content is what Admin configured for this program, nothing more. */
export default async function ProgramPage({ params }: Props) {
  const { path } = await params;
  const [p, me, brand] = await Promise.all([load(path), getMe().catch(() => null), getBranding()]);
  if (!p) notFound();
  const status = programStatusLabel(p);
  const paragraphs = p.description?.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean) ?? [];
  const workspace = me?.workspaces[0] ? WORKSPACE_BASE_PATH[me.workspaces[0]] : null;
  return (
    <>
      <StructuredData p={p} provider={brand?.name ?? 'رادار'} />
      <PageHero
        crumbs={[{ href: '/', label: 'خانه' }, { href: '/programs', label: 'برنامه‌ها' }, { label: p.title }]}
        title={p.title}
        meta={<Badge dot className={cn(status.tone === 'open' ? 'bg-primary text-black' : 'bg-on-ink/10 text-on-ink')}>{status.label}</Badge>}
      >
        {p.summary}
      </PageHero>

      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-5 pt-12 md:px-8 md:pt-16 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-12">
          {p.coverImageUrl ? <img src={p.coverImageUrl} alt={p.title} className="aspect-video w-full rounded-hero object-cover" /> : null}
          {paragraphs.length ? (
            <section aria-labelledby="about-title">
              <h2 id="about-title" className="text-2xl font-bold">درباره‌ی برنامه</h2>
              <div className="mt-4 max-w-[68ch] space-y-4 text-[16.5px] leading-9">
                {paragraphs.map((t, i) => <p key={i} className="whitespace-pre-line">{t}</p>)}
              </div>
            </section>
          ) : null}
          {p.eligibility.length ? (
            <section aria-labelledby="who-title">
              <h2 id="who-title" className="text-2xl font-bold">این برنامه برای چه شرکت‌هایی است</h2>
              <ul className="mt-5 space-y-3">
                {p.eligibility.map((t) => (
                  <li key={t} className="flex gap-3 leading-8"><CheckCircle2 className="site-glyph mt-1.5 size-5 shrink-0 text-link" aria-hidden />{t}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {!paragraphs.length && !p.eligibility.length ? (
            <p className="rounded-card border border-dashed border-border-strong bg-surface px-6 py-10 text-center text-muted">جزئیات این برنامه به‌زودی منتشر می‌شود.</p>
          ) : null}
          <Link href="/programs" className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-link hover:underline">
            <ArrowLeft className="site-glyph size-4 rotate-180" aria-hidden /> همه‌ی برنامه‌ها
          </Link>
        </div>
        <aside aria-label="اطلاعات ثبت‌نام" className="order-first lg:sticky lg:top-24 lg:order-none lg:self-start">
          <ApplyCard p={p} workspace={workspace} />
        </aside>
      </div>
    </>
  );
}

function ApplyCard({ p, workspace }: { p: PublicProgramDetail; workspace: string | null }) {
  const band = p.applicationOpen && p.applyUntil
    ? { tone: 'bg-primary text-black', label: 'مهلت ارسال درخواست', value: programDay(p.applyUntil), sub: 'text-black/70' }
    : p.status === 'completed'
      ? { tone: 'bg-surface-2', label: 'وضعیت', value: 'این دوره برگزار شده است', sub: 'text-muted' }
      : p.applyFrom && new Date(p.applyFrom) > new Date()
        ? { tone: 'bg-primary-soft', label: 'شروع ثبت‌نام', value: programDay(p.applyFrom), sub: 'text-muted' }
        : { tone: 'bg-surface-2', label: 'وضعیت ثبت‌نام', value: p.status === 'ongoing' ? 'ثبت‌نام بسته شده است' : 'هنوز اعلام نشده', sub: 'text-muted' };
  const facts = [
    p.startsOn ? { Icon: CalendarDays, k: 'شروع برنامه', v: programDay(p.startsOn) } : null,
    p.endsOn ? { Icon: CalendarCheck, k: 'پایان برنامه', v: programDay(p.endsOn) } : null,
    p.capacity ? { Icon: Users, k: 'ظرفیت', v: `${formatNumber(p.capacity)} شرکت` } : null,
  ].filter((f): f is NonNullable<typeof f> => !!f);
  return (
    <Card className="overflow-hidden">
      <div className={cn('p-5', band.tone)}>
        <div className={cn('text-sm', band.sub)}>{band.label}</div>
        <div className="mt-1 text-[22px] font-black leading-snug">{band.value}</div>
      </div>
      {facts.length ? (
        <dl className="divide-y divide-border px-5">
          {facts.map(({ Icon, k, v }) => (
            <div key={k} className="flex items-center justify-between gap-4 py-3.5 text-[15px]">
              <dt className="flex items-center gap-2 text-muted"><Icon className="site-glyph size-4" aria-hidden />{k}</dt>
              <dd className="font-semibold text-text-strong">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {p.applicationOpen ? (
        <div className="p-5 pt-2">
          {workspace ? (
            <Link href={workspace} className={cn(buttonVariants({ variant: 'accent', size: 'lg' }), 'w-full')}>ادامه در فضای کاری <ArrowLeft aria-hidden /></Link>
          ) : (
            <>
              <Link href={`/register?program=${encodeURIComponent(p.path)}`} className={cn(buttonVariants({ variant: 'accent', size: 'lg' }), 'w-full')}>شروع درخواست <ArrowLeft aria-hidden /></Link>
              <p className="mt-3 text-center text-[13px] text-muted">ابتدا با شماره‌ی موبایل ثبت‌نام می‌کنید.</p>
            </>
          )}
        </div>
      ) : null}
    </Card>
  );
}

/** schema.org EducationalOccupationalProgram with only the facts the program actually has. */
function StructuredData({ p, provider }: { p: PublicProgramDetail; provider: string }) {
  const url = siteUrl();
  const data = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOccupationalProgram',
    name: p.title,
    ...(p.summary ? { description: p.summary } : {}),
    ...(url ? { url: new URL(`/programs/${p.path}`, url).href } : {}),
    provider: { '@type': 'Organization', name: provider },
    ...(p.startsOn ? { startDate: p.startsOn } : {}),
    ...(p.endsOn ? { endDate: p.endsOn } : {}),
    ...(p.applyUntil ? { applicationDeadline: p.applyUntil.slice(0, 10) } : {}),
    ...(p.applyFrom ? { applicationStartDate: p.applyFrom.slice(0, 10) } : {}),
    ...(p.capacity ? { maximumEnrollment: p.capacity } : {}),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
