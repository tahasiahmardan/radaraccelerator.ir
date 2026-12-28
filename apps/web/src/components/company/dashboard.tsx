import { LIFECYCLE_POSITION_LABEL, MEMBER_ROLE_LABELS, type CompanyDashboard } from '@radar/contracts';
import { Avatar, Badge, buttonVariants, Card, ChevronSteps, ProgressBar, StatePanel, StatTile, cn } from '@radar/ui';
import { ArrowLeft, BookOpen, Building2, CalendarRange, Check, CircleDashed, GraduationCap, History, ListChecks, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { DecisionCard } from './decision';
import { StageSteps } from './stage-steps';
import { COMPANY_BASE } from './bits';
import { companyLessonHref, COMPANY_PROGRAM } from '../learning/paths';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));
const day = (iso: string) => formatJalaliDate(new Date(iso.length === 10 ? `${iso}T00:00:00+03:30` : iso), { dateStyle: 'long' });
const DAY_MS = 86_400_000;
const SHORT: Record<string, string> = { profile: 'پروفایل شرکت', team: 'اعضای تیم', apply: 'درخواست پذیرش', submitted: 'ارسال درخواست', requests: 'مدارک تکمیلی', follow: 'پیگیری پذیرش' };

/**
 * Company dashboard (Company spec §13.1): one page whose content follows the company's lifecycle level.
 * It shows only what exists for this company; nothing is filled with sample numbers. Tasks, meetings and
 * feedback join as their modules arrive (6.1, 6.4).
 */
export function CompanyDashboardView({ d, now = new Date(), upcoming }: { d: CompanyDashboard; now?: Date; upcoming?: ReactNode }) {
  const status = LIFECYCLE_POSITION_LABEL[d.position];
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted">{[d.company.name, d.program?.title, status].filter(Boolean).join(' · ')}</p>
        <h1 className="mt-1 text-[26px] font-bold md:text-[30px]">سلام، خوش آمدید</h1>
      </div>
      {d.position === 'registered' ? <Registered d={d} /> : d.position === 'applicant' ? <Applicant d={d} upcoming={upcoming} /> : d.position === 'participant' ? <Participant d={d} now={now} upcoming={upcoming} /> : <Graduated d={d} />}
    </div>
  );
}

function Hero({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-hero border border-transparent bg-ink-block p-6 text-white dark:border-border-strong md:p-8">
      <div className="relative">
        <div className="text-sm text-white/70">{eyebrow}</div>
        <h2 className="mt-1 text-2xl font-black text-white md:text-[30px]">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function StepsHero({ d }: { d: CompanyDashboard }) {
  const current = Math.max(0, d.steps.findIndex((s) => !s.done));
  const next = d.steps[current]!;
  const done = d.steps.filter((s) => s.done).length;
  return (
    <Hero eyebrow={`${n(done)} از ${n(d.steps.length)} قدم انجام شده`} title={next.title}>
      <ChevronSteps steps={d.steps.map((s) => SHORT[s.key] ?? s.title)} current={current} surface="ink" className="mt-6 hidden md:flex" />
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/15 md:hidden">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((done / d.steps.length) * 100)}%` }} />
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        {next.cta ? (
          <Link href={next.cta.href} className={buttonVariants({ variant: 'accent' })}>
            {next.cta.label} <ArrowLeft aria-hidden />
          </Link>
        ) : null}
        <span className="max-w-xl text-sm leading-7 text-white/75">{next.text}</span>
      </div>
    </Hero>
  );
}

function Steps({ d }: { d: CompanyDashboard }) {
  return (
    <Card className="min-w-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold">قدم‌های شما</h2>
      </div>
      <ol className="divide-y divide-border">
        {d.steps.map((s, i) => (
          <li key={s.key} className="flex items-start gap-4 px-5 py-4">
            <span className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold', s.done ? 'bg-primary text-on-primary' : 'border border-border-strong text-muted')}>
              {s.done ? <Check className="size-4" aria-hidden /> : n(i + 1)}
            </span>
            <div className="min-w-0 flex-1">
              <div className={cn('font-medium', s.done ? 'text-muted' : 'text-text-strong')}>
                {s.title}
                {s.done ? <span className="sr-only"> (انجام شد)</span> : null}
              </div>
              <p className="mt-0.5 text-sm leading-6 text-muted">{s.text}</p>
              {s.cta && !s.done ? (
                <Link href={s.cta.href} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link hover:underline sm:hidden">
                  {s.cta.label} <ArrowLeft className="size-4" aria-hidden />
                </Link>
              ) : null}
            </div>
            {s.cta && !s.done ? (
              <Link href={s.cta.href} className="hidden min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-link hover:underline sm:inline-flex">
                {s.cta.label} <ArrowLeft className="size-4" aria-hidden />
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function ProfileCard({ d }: { d: CompanyDashboard }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">پروفایل شرکت</h2>
        <Link href={COMPANY_BASE} className="text-sm text-link hover:underline">دیدن پروفایل</Link>
      </div>
      <ProgressBar className="mt-4" label="تکمیل" value={d.completion.percent} />
      <ul className="mt-4 space-y-2 text-sm">
        {d.completion.sections.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            {s.done ? <Check className="size-4 text-success" aria-hidden /> : <CircleDashed className="size-4 text-muted" aria-hidden />}
            <span className={s.done ? 'text-muted' : 'text-text-strong'}>{s.title}</span>
            <span className="sr-only">{s.done ? 'کامل' : 'ناقص'}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function OpenPrograms({ d }: { d: CompanyDashboard }) {
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">برنامه‌های در حال ثبت‌نام</h2>
      {d.openPrograms.length ? (
        <ul className="mt-4 space-y-3">
          {d.openPrograms.map((p) => (
            <li key={p.id}>
              <Link href={`/programs/${p.slug}`} className="flex gap-3 rounded-control p-1 hover:bg-surface-2/60">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-link"><CalendarRange className="size-5" aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block font-medium text-text-strong">{p.title}</span>
                  <span className="block text-sm text-muted">{p.applyUntil ? `مهلت درخواست: ${day(p.applyUntil)}` : 'مهلت درخواست اعلام می‌شود'}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <StatePanel className="px-0 py-6" icon={<CalendarRange aria-hidden />} title="الان برنامه‌ای در حال ثبت‌نام نیست" description="زمان ثبت‌نام دوره‌ی بعد در صفحه‌ی برنامه‌ها اعلام می‌شود." action={<Link href="/programs" className="text-sm font-medium text-link hover:underline">صفحه‌ی برنامه‌ها</Link>} />
      )}
    </Card>
  );
}

function TeamCard({ d }: { d: CompanyDashboard }) {
  return (
    <StatTile
      label="اعضای تیم"
      value={`${n(d.teamCount)} نفر`}
      hint={
        <Link href={`${COMPANY_BASE}/team`} className="text-link hover:underline">
          {d.you.role === 'owner' ? 'مدیریت اعضا' : 'دیدن اعضا'}
        </Link>
      }
    />
  );
}

function Coaches({ d, title = 'کوچ شما' }: { d: CompanyDashboard; title?: string }) {
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {d.coaches.length ? (
        <ul className="mt-4 space-y-3">
          {d.coaches.map((c) => (
            <li key={c.id} className="flex items-center gap-3">
              <Avatar name={c.fullName} size={40} />
              <div>
                <div className="font-medium text-text-strong">{c.fullName}</div>
                <div className="text-sm text-muted">کوچ برنامه</div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[15px] leading-7 text-muted">هنوز کوچی برای شما تعیین نشده است. بعد از تعیین، نام کوچ همین‌جا می‌آید.</p>
      )}
    </Card>
  );
}

function Timeline({ d }: { d: CompanyDashboard }) {
  if (!d.history.length) return null;
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><History className="size-5 text-muted" aria-hidden /> سابقه‌ی وضعیت</h2>
      <ol className="mt-4 space-y-3 border-s border-border ps-4">
        {d.history.map((h, i) => (
          <li key={`${h.at}-${i}`} className="relative">
            <span className={cn('absolute -start-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-surface', i === 0 ? 'bg-primary' : 'bg-border-strong')} aria-hidden />
            <div className="font-medium text-text-strong">{h.label}</div>
            <div className="text-sm text-muted">{day(h.at)}</div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Registered({ d }: { d: CompanyDashboard }) {
  return (
    <>
      <StepsHero d={d} />
      {d.decision ? <DecisionCard d={d.decision} compact href="/workspace/company/application#decision" /> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="تکمیل پروفایل" value={`${n(d.completion.percent)}٪`} hint={d.completion.percent === 100 ? 'کامل است' : `${n(d.completion.sections.filter((s) => !s.done).length)} بخش مانده`} />
        <TeamCard d={d} />
        <StatTile label="برنامه‌ی در حال ثبت‌نام" value={d.openPrograms.length ? `${n(d.openPrograms.length)} برنامه` : 'فعلاً نیست'} hint={d.openPrograms[0]?.applyUntil ? `نزدیک‌ترین مهلت: ${day(d.openPrograms[0].applyUntil)}` : 'در صفحه‌ی برنامه‌ها اعلام می‌شود'} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Steps d={d} />
        <div className="min-w-0 space-y-6">
          <OpenPrograms d={d} />
          <ProfileCard d={d} />
        </div>
      </div>
    </>
  );
}

function Applicant({ d, upcoming }: { d: CompanyDashboard; upcoming?: ReactNode }) {
  return (
    <>
      <StepsHero d={d} />
      {d.decision ? <DecisionCard d={d.decision} compact href="/workspace/company/application#decision" /> : null}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="min-w-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">مراحل پذیرش این برنامه</h2>
            <p className="mt-0.5 text-sm text-muted">به همین ترتیب انجام می‌شود؛ زمان هر مرحله به شما اعلام می‌شود.</p>
          </div>
          <StageSteps stages={d.stages} />
        </Card>
        <div className="min-w-0 space-y-6">
          {upcoming}
          <Coaches d={d} title="کوچ پیگیری‌کننده" />
          <Timeline d={d} />
          <ProfileCard d={d} />
        </div>
      </div>
    </>
  );
}

function Participant({ d, now, upcoming }: { d: CompanyDashboard; now: Date; upcoming?: ReactNode }) {
  const p = d.program;
  const start = p?.startsOn ? new Date(`${p.startsOn}T00:00:00+03:30`) : null;
  const end = p?.endsOn ? new Date(`${p.endsOn}T00:00:00+03:30`) : null;
  const total = start && end ? Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY_MS)) : null;
  const passed = start && total ? Math.min(total, Math.max(0, Math.round((now.getTime() - start.getTime()) / DAY_MS))) : null;
  const notStarted = start ? now < start : false;
  return (
    <>
      <Hero eyebrow="شرکت‌کننده‌ی فعال" title={p?.title ?? 'برنامه‌ی شتاب‌دهی'}>
        {total !== null && passed !== null ? (
          <div className="mt-6 max-w-2xl">
            <div className="flex justify-between text-sm text-white/75">
              <span>{p?.startsOn ? day(p.startsOn) : ''}</span>
              <span>{p?.endsOn ? day(p.endsOn) : ''}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={passed} aria-label="گذشت زمان برنامه">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((passed / total) * 100)}%` }} />
            </div>
            <p className="mt-3 text-sm text-white/75">{notStarted ? `برنامه ${day(p!.startsOn!)} شروع می‌شود.` : `روز ${n(passed)} از ${n(total)}`}</p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-white/75">زمان‌بندی برنامه به‌زودی اعلام می‌شود.</p>
        )}
      </Hero>
      {d.decision ? <DecisionCard d={d.decision} compact href="/workspace/company/application#decision" /> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="روزهای باقی‌مانده" value={total !== null && passed !== null ? `${n(Math.max(0, total - passed))} روز` : '—'} hint={p?.endsOn ? `پایان: ${day(p.endsOn)}` : 'تاریخ پایان اعلام نشده'} />
        <TeamCard d={d} />
        <StatTile label="تکمیل پروفایل" value={`${n(d.completion.percent)}٪`} hint={<Link href={COMPANY_BASE} className="text-link hover:underline">پروفایل شرکت</Link>} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="min-w-0">
          {d.roadmap ? <RoadmapCard r={d.roadmap} /> : <StatePanel icon={<Building2 aria-hidden />} title="نقشه‌ی راه برنامه" description="فازها، اهداف و نقاط عطف شما همین‌جا نشان داده می‌شوند؛ کوچ برنامه آن‌ها را برایتان تعریف می‌کند." />}
        </Card>
        <div className="min-w-0 space-y-6">
          {upcoming}
          {d.tasks ? <TasksCard t={d.tasks} r={d.reports} /> : null}
          {d.learning ? <LearningCard l={d.learning} /> : null}
          <Coaches d={d} />
          <Timeline d={d} />
        </div>
      </div>
    </>
  );
}

function Graduated({ d }: { d: CompanyDashboard }) {
  return (
    <>
      <Hero eyebrow="فارغ‌التحصیل" title={d.program?.title ?? 'برنامه‌ی شتاب‌دهی'}>
        <div className="mt-5 flex flex-wrap items-center gap-3 text-white/80">
          <GraduationCap className="size-5 text-primary" aria-hidden />
          <span>{d.graduatedAt ? `دوره را ${day(d.graduatedAt)} به پایان رساندید.` : 'دوره را به پایان رساندید.'}</span>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/70">سوابق، گزارش‌ها و مدارک شما در فضای کاری می‌ماند و همیشه در دسترس است.</p>
      </Hero>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="دوره‌ی برنامه" value={d.program?.startsOn && d.program.endsOn ? `${n(Math.round((new Date(d.program.endsOn).getTime() - new Date(d.program.startsOn).getTime()) / DAY_MS))} روز` : '—'} hint={d.program?.startsOn ? `از ${day(d.program.startsOn)}` : undefined} />
        <TeamCard d={d} />
        <StatTile label="نقش شما" value={MEMBER_ROLE_LABELS[d.you.role]} hint={<Link href={COMPANY_BASE} className="text-link hover:underline">پروفایل شرکت</Link>} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="min-w-0">
          <StatePanel icon={<Users aria-hidden />} title="خلاصه‌ی عملکرد و بایگانی" description="جمع‌بندی پایانی، گزارش‌ها و مدارک برنامه در بخش «عملکرد و سوابق» نگه داشته می‌شود." action={<Link href="/workspace/performance" className={buttonVariants({ variant: "secondary" })}>عملکرد و سوابق</Link>} />
        </Card>
        <div className="min-w-0 space-y-6">
          {d.learning && d.learning.courses ? <LearningCard l={d.learning} /> : null}
          <Coaches d={d} title="کوچ دوره" />
          <Timeline d={d} />
        </div>
      </div>
    </>
  );
}

function TasksCard({ t, r }: { t: NonNullable<CompanyDashboard['tasks']>; r: CompanyDashboard['reports'] }) {
  const owed = t.open + t.revision;
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><ListChecks className="size-5 text-muted" aria-hidden /> وظایف و گزارش‌ها</h2>
        <Link href="/workspace/tasks" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link hover:underline">همه <ArrowLeft className="size-4" aria-hidden /></Link>
      </div>
      <p className="mt-1 text-sm text-muted">
        {owed ? `${n(owed)} وظیفه منتظر شماست` : 'وظیفه‌ی بازی ندارید'}
        {t.revision ? `؛ ${n(t.revision)} مورد نیاز به اصلاح` : ''}
        {t.submitted ? `؛ ${n(t.submitted)} مورد در انتظار بررسی کوچ` : ''}.
      </p>
      {t.next ? (
        <Link href={`/workspace/tasks/${t.next.id}`} className="mt-3 block rounded-control bg-surface-2 px-3.5 py-3 hover:bg-surface-2/70">
          <div className="text-[13px] text-muted">قدم بعدی</div>
          <div className="mt-0.5 font-medium text-text-strong">{t.next.title}</div>
          <div className={cn('text-[13px]', t.overdue ? 'text-danger' : 'text-muted')}>{t.next.dueOn ? `مهلت ${day(t.next.dueOn)}` : 'بدون مهلت'}{t.overdue ? ` · ${n(t.overdue)} مورد از مهلت گذشته` : ''}</div>
        </Link>
      ) : null}
      {r?.next ? (
        <Link href={`/workspace/tasks/reports/${r.next.key}`} className="mt-3 block rounded-control bg-surface-2 px-3.5 py-3 hover:bg-surface-2/70">
          <div className="text-[13px] text-muted">گزارش دوره‌ای بعدی{r.owed > 1 ? ` · ${n(r.owed)} گزارش منتظر شماست` : ''}</div>
          <div className="mt-0.5 font-medium text-text-strong">{r.next.title}</div>
          <div className={cn('text-[13px]', r.overdue ? 'text-danger' : 'text-muted')}>مهلت {day(r.next.dueOn)}{r.overdue ? ` · ${n(r.overdue)} گزارش از مهلت گذشته` : ''}</div>
        </Link>
      ) : null}
    </Card>
  );
}

function LearningCard({ l }: { l: NonNullable<CompanyDashboard['learning']> }) {
  const pct = l.lessons ? Math.round((l.done / l.lessons) * 100) : 0;
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><BookOpen className="size-5 text-muted" aria-hidden /> آموزش</h2>
        <Link href={COMPANY_PROGRAM} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link hover:underline">همه <ArrowLeft className="size-4" aria-hidden /></Link>
      </div>
      {l.courses ? (
        <>
          <ProgressBar value={pct} label={`درس‌ها: ${n(l.done)} از ${n(l.lessons)}`} className="mt-3" />
          <p className="mt-2 text-sm text-muted">{n(l.completed)} از {n(l.courses)} دوره کامل شده است.</p>
          {l.next ? (
            <Link href={companyLessonHref(l.next.courseId, l.next.lessonId)} className="mt-3 block rounded-control bg-surface-2 px-3.5 py-3 hover:bg-surface-2/70">
              <div className="text-[13px] text-muted">درس بعدی · {l.next.courseTitle}</div>
              <div className="mt-0.5 font-medium text-text-strong">{l.next.lessonTitle}</div>
            </Link>
          ) : null}
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">هنوز دوره‌ای برای برنامه‌ی شما منتشر نشده است.</p>
      )}
    </Card>
  );
}

function RoadmapCard({ r }: { r: NonNullable<CompanyDashboard['roadmap']> }) {
  const p = r.progress;
  const pct = p.milestones.total ? Math.round((p.milestones.done / p.milestones.total) * 100) : 0;
  return (
    <div className="p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">نقشه‌ی راه شما</h2>
          <p className="mt-0.5 text-sm text-muted">{r.currentPhase ? `فاز فعلی: ${r.currentPhase}` : `${n(r.phases)} فاز`}</p>
        </div>
        <Link href="/workspace/program" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link hover:underline">دیدن نقشه‌ی راه <ArrowLeft className="size-4" aria-hidden /></Link>
      </div>
      <ProgressBar value={pct} label={`نقاط عطف: ${n(p.milestones.done)} از ${n(p.milestones.total)}`} className="mt-4" />
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-control bg-surface-2 px-3.5 py-3">
          <dt className="text-[13px] text-muted">نقطه‌ی عطف بعدی</dt>
          <dd className="mt-0.5 font-medium text-text-strong">{p.next ? p.next.title : 'همه انجام شده‌اند'}</dd>
          {p.next?.dueOn ? <dd className="text-[13px] text-muted">مهلت {day(p.next.dueOn)}</dd> : null}
        </div>
        <div className="rounded-control bg-surface-2 px-3.5 py-3">
          <dt className="text-[13px] text-muted">اهداف محقق‌شده</dt>
          <dd className="mt-0.5 font-medium text-text-strong">{n(p.objectives.done)} از {n(p.objectives.total)}</dd>
          {p.milestones.overdue ? <dd className="text-[13px] text-danger">{n(p.milestones.overdue)} نقطه‌ی عطف از مهلت گذشته</dd> : null}
        </div>
      </dl>
    </div>
  );
}
