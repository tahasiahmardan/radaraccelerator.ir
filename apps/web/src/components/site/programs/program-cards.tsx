import type { PublicProgram } from '@radar/contracts';
import { Badge, ChevronField, cn, StatePanel } from '@radar/ui';
import { ArrowLeft, CalendarClock, CloudOff } from 'lucide-react';
import Link from 'next/link';
import { formatNumber } from '@/lib/format';
import { programDay as day, programHref, programStatusLabel } from './program-format';

/** Open calls first get the dark card; everything else is a calm card. Data comes from the programs module. */
export function ProgramCards({ programs, emptyText }: { programs: PublicProgram[] | null; emptyText: string }) {
  if (programs === null) {
    return (
      <div className="rounded-hero border border-border bg-surface">
        <StatePanel tone="danger" icon={<CloudOff />} title="فهرست برنامه‌ها الان در دسترس نیست" description="چند دقیقه‌ی دیگر دوباره سر بزنید. اگر مشکل ماند، از صفحه‌ی تماس به ما خبر بدهید." />
      </div>
    );
  }
  if (programs.length === 0) {
    return (
      <div className="rounded-hero border border-dashed border-border-strong bg-surface">
        <StatePanel icon={<CalendarClock />} title="فراخوان بازی نداریم" description={emptyText} />
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {programs.map((p) => (
        <li key={p.id} className={cn(programs.length === 1 && 'md:col-span-2')}>
          {p.applicationOpen ? <OpenCard p={p} /> : <PlainCard p={p} />}
        </li>
      ))}
    </ul>
  );
}

function Facts({ p, onInk }: { p: PublicProgram; onInk?: boolean }) {
  const facts = [
    p.startsOn ? `شروع: ${day(p.startsOn)}` : null,
    p.applicationOpen && p.applyUntil ? `مهلت درخواست: ${day(p.applyUntil)}` : null,
    p.capacity ? `ظرفیت: ${formatNumber(p.capacity)} شرکت` : null,
  ].filter(Boolean) as string[];
  if (!facts.length) return null;
  return (
    <ul className={cn('mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm', onInk ? 'text-on-ink/70' : 'text-muted')}>
      {facts.map((f) => <li key={f}>{f}</li>)}
    </ul>
  );
}

function OpenCard({ p }: { p: PublicProgram }) {
  return (
    <Link href={programHref(p)} className="group relative flex h-full min-h-[240px] flex-col overflow-hidden rounded-hero border border-primary/30 bg-ink-block p-7 text-on-ink outline-offset-4 md:p-8">
      <ChevronField className="pointer-events-none absolute -end-16 -top-10 w-[360px] text-primary opacity-30" />
      <div className="relative flex flex-1 flex-col">
        {p.coverImageUrl ? <img src={p.coverImageUrl} alt="" className="mb-4 aspect-video w-full rounded-card object-cover" loading="lazy" /> : null}
        <Badge dot className="self-start bg-primary text-black">در حال ثبت‌نام</Badge>
        <h3 className="mt-auto pt-10 text-2xl font-black leading-snug text-on-ink">{p.title}</h3>
        {p.summary ? <p className="mt-2 max-w-[52ch] leading-7 text-on-ink/75">{p.summary}</p> : null}
        <Facts p={p} onInk />
        <span className="mt-6 inline-flex items-center gap-2 font-semibold text-primary">
          جزئیات و درخواست <ArrowLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

function PlainCard({ p }: { p: PublicProgram }) {
  const { label, tone } = programStatusLabel(p);
  const ongoing = tone === 'ongoing';
  return (
    <Link href={programHref(p)} className="group flex h-full min-h-[240px] flex-col rounded-hero border border-border bg-surface p-7 transition-colors duration-150 hover:border-border-strong md:p-8">
      {p.coverImageUrl ? <img src={p.coverImageUrl} alt="" className="mb-4 aspect-video w-full rounded-card object-cover" loading="lazy" /> : null}
      <Badge dot tone={ongoing ? 'success' : undefined} className="self-start">{label}</Badge>
      <h3 className="mt-auto pt-10 text-2xl font-black leading-snug">{p.title}</h3>
      {p.summary ? <p className="mt-2 max-w-[52ch] leading-7 text-muted">{p.summary}</p> : null}
      <Facts p={p} />
      <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-link">
        {tone === 'upcoming' ? 'ثبت‌نام هنوز باز نشده است' : 'ثبت‌نام این دوره بسته شده است'}
        <ArrowLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />
      </span>
    </Link>
  );
}
