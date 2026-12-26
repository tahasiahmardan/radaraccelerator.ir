import type { PublicProgram } from '@radar/contracts';
import { StatePanel } from '@radar/ui';
import { ArrowLeft, CalendarClock, CloudOff } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/site/page-hero';
import { ProgramCards } from '@/components/site/programs/program-cards';
import { programDay, programHref } from '@/components/site/programs/program-format';
import { formatNumber } from '@/lib/format';
import { getPublicPrograms } from '@/lib/server-api';
import { siteUrl } from '@/lib/site-url';

const DESCRIPTION = 'برنامه‌های شتاب‌دهی صادرات رادار: فراخوان‌های باز، برنامه‌های پیش رو و دوره‌های برگزارشده.';

export function generateMetadata(): Metadata {
  const url = siteUrl();
  return {
    title: 'برنامه‌ها',
    description: DESCRIPTION,
    ...(url ? { metadataBase: url, alternates: { canonical: '/programs' } } : {}),
    openGraph: { type: 'website', locale: 'fa_IR', title: 'برنامه‌ها', description: DESCRIPTION, ...(url ? { url: '/programs' } : {}) },
  };
}

/** Public Website › Programs (checkpoint 2.2). */
export default async function ProgramsPage() {
  const programs = await getPublicPrograms('all');
  const current = programs?.filter((p) => p.status !== 'completed') ?? [];
  const past = programs?.filter((p) => p.status === 'completed') ?? [];
  const open = current.filter((p) => p.applicationOpen).length;
  return (
    <>
      <PageHero crumbs={[{ href: '/', label: 'خانه' }, { label: 'برنامه‌ها' }]} title="برنامه‌های شتاب‌دهی">
        {programs && open ? `ثبت‌نام ${formatNumber(open)} برنامه همین حالا باز است.` : DESCRIPTION}
      </PageHero>

      <div className="mx-auto max-w-[1200px] px-5 md:px-8">
        {programs === null ? (
          <div className="mt-14 rounded-hero border border-border bg-surface">
            <StatePanel tone="danger" icon={<CloudOff />} title="فهرست برنامه‌ها الان در دسترس نیست" description="چند دقیقه‌ی دیگر دوباره سر بزنید. اگر مشکل ماند، به ما اطلاع بدهید." />
          </div>
        ) : programs.length === 0 ? (
          <div className="mt-14 rounded-hero border border-dashed border-border-strong bg-surface">
            <StatePanel icon={<CalendarClock />} title="هنوز برنامه‌ای منتشر نشده است" description="برنامه‌ها پس از انتشار همین‌جا اعلام می‌شوند." />
          </div>
        ) : (
          <>
            <section aria-labelledby="current-title" className="pt-14 md:pt-20">
              <h2 id="current-title" className="text-[24px] font-black md:text-[30px]">برنامه‌های جاری و پیش رو</h2>
              <div className="mt-6">
                <ProgramCards programs={current} emptyText="فعلاً ثبت‌نام هیچ برنامه‌ای باز نیست. برنامه‌های بعدی همین‌جا اعلام می‌شوند." />
              </div>
            </section>
            {past.length ? <PastPrograms programs={past} /> : null}
          </>
        )}
      </div>
    </>
  );
}

function PastPrograms({ programs }: { programs: PublicProgram[] }) {
  return (
    <section aria-labelledby="past-title" className="pt-16 md:pt-20">
      <h2 id="past-title" className="text-[24px] font-black md:text-[30px]">دوره‌های برگزارشده</h2>
      <ul className="mt-6 divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
        {programs.map((p) => (
          <li key={p.id}>
            <Link href={programHref(p)} className="group flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 transition-colors duration-150 hover:bg-surface-2 md:px-6">
              <span className="min-w-0 font-semibold text-text-strong">{p.title}</span>
              <span className="flex items-center gap-3 text-sm text-muted">
                {p.startsOn ? <span>{p.endsOn ? `${programDay(p.startsOn)} تا ${programDay(p.endsOn)}` : programDay(p.startsOn)}</span> : null}
                <ArrowLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
