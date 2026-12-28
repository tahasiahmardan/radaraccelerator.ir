import type { CompanyCourseView, CompanyLearningView, CourseCard } from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card, StatePanel } from '@radar/ui';
import { ArrowLeft, BookOpen, CheckCircle2, Circle, ClipboardCheck, Clock, FileText, GraduationCap, Lock, PlayCircle, Target } from 'lucide-react';
import Link from 'next/link';
import { formatJalaliDate } from '@/lib/format';
import { LessonMeter, minutesText, n, ProgressBadge } from './bits';
import { COMPANY_FINANCE } from '@/components/finance/paths';
import { companyCourseHref, companyLessonHref } from './paths';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });

/** Company › Program & Learning › learning center (Company spec §13.3 B, P-45). */
export function LearningCenter({ v }: { v: CompanyLearningView }) {
  const preview = v.state === 'preview';
  return (
    <section className="space-y-4" aria-labelledby="learning-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="learning-title" className="text-xl font-semibold">مرکز آموزش</h2>
            {preview ? <Badge tone="neutral">پیش‌نمایش</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            {preview
              ? 'موضوع دوره‌های برنامه را ببینید؛ درس‌ها، ویدئوها و منابع بعد از پذیرش باز می‌شوند.'
              : v.totals.courses
                ? `${n(v.totals.completed)} از ${n(v.totals.courses)} دوره تمام شده · ${n(v.totals.done)} از ${n(v.totals.lessons)} درس`
                : 'دوره‌های برنامه‌ی شما همین‌جا نشان داده می‌شوند.'}
          </p>
        </div>
      </div>
      {v.state === 'archived' ? <Alert tone="info" title="فقط‌خواندنی">برنامه‌ی شما به پایان رسیده است؛ دوره‌ها و سوابق یادگیری برای مرور باز است و پیشرفت تازه ثبت نمی‌شود.</Alert> : null}
      {v.courses.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {v.courses.map((c) => (
            <li key={c.id} className="min-w-0">
              <CourseTile c={c} preview={preview} archived={v.state === 'archived'} />
            </li>
          ))}
        </ul>
      ) : (
        <Card className="min-w-0">
          <StatePanel
            icon={<BookOpen aria-hidden />}
            title={preview ? 'دوره‌ای برای پیش‌نمایش منتشر نشده' : 'هنوز دوره‌ای برای برنامه‌ی شما منتشر نشده'}
            description={preview ? 'دوره‌های برنامه بعد از انتشار، همین‌جا معرفی می‌شوند.' : 'وقتی مدیر برنامه دوره‌ای منتشر کند، همین‌جا با درس‌ها و پیشرفت شما دیده می‌شود.'}
          />
        </Card>
      )}
      {v.purchased.length ? (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold">دوره‌های خریداری‌شده</h3>
              <p className="mt-0.5 text-sm text-muted">دوره‌هایی که شرکت شما خریده است؛ در هر مرحله‌ای که باشید باز است.</p>
            </div>
            <Link href={COMPANY_FINANCE} className="text-sm font-medium text-link hover:underline">خرید و پرداخت</Link>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {v.purchased.map((c) => (
              <li key={c.id} className="min-w-0">
                <CourseTile c={c} preview={false} archived={false} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function CourseTile({ c, preview, archived }: { c: CourseCard; preview: boolean; archived: boolean }) {
  const meta = [`${n(c.lessons)} درس`, c.minutes ? minutesText(c.minutes) : null, c.hasVideo ? 'ویدئو' : null].filter(Boolean).join(' · ');
  const cta = c.status === 'completed' || archived ? 'مرور دوره' : c.status === 'in_progress' ? 'ادامه‌ی یادگیری' : 'شروع دوره';
  return (
    <Card className="flex h-full min-w-0 flex-col p-5">
      {c.coverImageUrl ? <img src={c.coverImageUrl} alt="" className="mb-4 aspect-video w-full rounded-card object-cover" loading="lazy" /> : null}
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-link"><GraduationCap className="size-5" aria-hidden /></span>
        {preview ? <Badge tone="neutral"><Lock className="size-3.5" aria-hidden /> بعد از پذیرش</Badge> : <ProgressBadge status={c.status} />}
      </div>
      <h3 className="mt-4 text-[17px] font-semibold text-text-strong">{c.title}</h3>
      <p className="mt-1.5 line-clamp-3 flex-1 text-[14.5px] leading-7 text-muted">{c.summary}</p>
      <p className="mt-3 text-[13px] text-muted">{meta}</p>
      {preview ? null : (
        <>
          <LessonMeter done={c.done} total={c.lessons} className="mt-3" />
          <Link href={c.status === 'completed' || archived || !c.nextLessonId ? companyCourseHref(c.id) : companyLessonHref(c.id, c.nextLessonId)} className={`${buttonVariants({ variant: c.status === 'completed' || archived ? 'secondary' : 'primary', size: 'md' })} mt-4 w-full`}>
            {cta} <ArrowLeft aria-hidden />
          </Link>
        </>
      )}
    </Card>
  );
}

/** Company › course page: objectives, lessons in order with what is done and by whom. */
export function CompanyCourse({ v }: { v: CompanyCourseView }) {
  const total = v.lessons.length;
  return (
    <div className="space-y-6">
      {v.state === 'archived' ? <Alert tone="info" title="فقط‌خواندنی">برنامه‌ی شما به پایان رسیده است؛ دوره برای مرور باز است.</Alert> : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <Card className="min-w-0 p-5 md:p-6">
            {v.course.coverImageUrl ? <img src={v.course.coverImageUrl} alt="" className="mb-4 aspect-video w-full rounded-card object-cover" /> : null}
            <p className="text-[15px] leading-8 text-text">{v.course.summary}</p>
            {v.course.objectives.length ? (
              <>
                <h2 className="mt-5 text-base font-semibold">بعد از این دوره</h2>
                <ul className="mt-2 space-y-1.5">
                  {v.course.objectives.map((o) => (
                    <li key={o} className="flex items-start gap-2 text-[14.5px] leading-7"><Target className="mt-1.5 size-4 shrink-0 text-muted" aria-hidden /> {o}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </Card>
          <Card className="min-w-0 overflow-hidden p-0">
            <h2 className="border-b border-border px-5 py-4 text-lg font-semibold">{`درس‌ها (${n(total)})`}</h2>
            {total ? (
              <ol className="divide-y divide-border">
                {v.lessons.map((l, i) => (
                  <li key={l.id}>
                    <Link href={companyLessonHref(v.course.id, l.id)} className="flex items-center gap-3 px-5 py-4 hover:bg-surface-2">
                      {l.done ? <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="انجام‌شده" /> : <Circle className="size-5 shrink-0 text-border-strong" aria-label="انجام‌نشده" />}
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-text-strong">{`${n(i + 1)}. ${l.title}`}</div>
                        <div className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-muted">
                          {l.minutes ? <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{minutesText(l.minutes)}</span> : null}
                          {l.hasVideo ? <span className="inline-flex items-center gap-1"><PlayCircle className="size-3.5" aria-hidden />ویدئو</span> : null}
                          {l.hasQuiz ? <span className="inline-flex items-center gap-1"><ClipboardCheck className="size-3.5" aria-hidden />آزمون</span> : null}
                          {l.resources ? <span className="inline-flex items-center gap-1"><FileText className="size-3.5" aria-hidden />{`${n(l.resources)} منبع`}</span> : null}
                          {l.done ? <span>{`انجام‌شده در ${day(l.done.at)} · ${l.done.by}`}</span> : null}
                        </div>
                      </div>
                      <ArrowLeft className="size-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <StatePanel icon={<BookOpen aria-hidden />} title="این دوره هنوز درسی ندارد" description="درس‌ها بعد از آماده شدن همین‌جا اضافه می‌شوند." />
            )}
          </Card>
        </div>
        <aside className="min-w-0 space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">پیشرفت شما</h2>
              <ProgressBadge status={v.status} />
            </div>
            <LessonMeter done={v.done} total={total} className="mt-4" />
            {v.nextLessonId && v.status !== 'completed' && v.state === 'active' ? (
              <Link href={companyLessonHref(v.course.id, v.nextLessonId)} className={`${buttonVariants({ variant: 'accent' })} mt-4 w-full`}>
                {v.status === 'in_progress' ? 'ادامه‌ی یادگیری' : 'شروع دوره'} <ArrowLeft aria-hidden />
              </Link>
            ) : null}
            {v.status === 'completed' ? <p className="mt-4 text-sm text-success">همه‌ی درس‌های این دوره را تمام کرده‌اید.</p> : null}
            <p className="mt-4 text-[12.5px] leading-6 text-muted">پیشرفت برای کل شرکت ثبت می‌شود؛ هر عضو درسی را تمام کند، برای همه تمام‌شده دیده می‌شود.</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
