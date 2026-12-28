import { PROGRAM_STAFF_LABELS, PROGRAM_STAFF_ROLES, PROGRAM_STEP_LABELS, PUBLIC_PROGRAM_STATUSES, type AdminProgramDetail, type ProgramStep } from '@radar/contracts';
import { Alert, Avatar, buttonVariants, Card, cn } from '@radar/ui';
import { CalendarDays, CalendarRange, Check, ChevronLeft, CircleAlert, ClipboardCheck, ExternalLink, FileBarChart, FolderKanban, ListChecks, MapPinned, Settings2, Users, Wallet } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProgramActivityList } from '@/components/admin/programs/activity-list';
import { dayRange, jalaliDay, leadsText, priceText, ProgramStatusBadge, PROGRAMS_BASE, setupHref } from '@/components/admin/programs/bits';
import { StatusPanel } from '@/components/admin/programs/status-panel';
import { BackLink } from '@/components/admin/users/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatNumber, toPersianDigits } from '@/lib/format';
import { getAdminProgram, getProgramApplicants, getProgramRoadmap, getProgramProjectEvaluations, getProgramReports, getProgramTasks } from '@/lib/server-api';
import { applicantsHref } from '@/components/admin/admission/bits';

export const metadata: Metadata = { title: 'برنامه' };

const stepSummary = (p: AdminProgramDetail, s: ProgramStep): string => {
  switch (s) {
    case 'general':
      return p.summary ?? 'خلاصه‌ای ثبت نشده است.';
    case 'schedule':
      return [dayRange(p.applyFrom, p.applyUntil) ? `ثبت‌نام ${dayRange(p.applyFrom, p.applyUntil)}` : null, p.startsOn ? `شروع ${jalaliDay(p.startsOn)}` : null].filter(Boolean).join('، ') || 'تاریخی تعیین نشده است.';
    case 'capacity':
      return [p.capacity ? `${formatNumber(p.capacity)} شرکت` : 'ظرفیت تعیین نشده', priceText(p.priceIrr)].join('، ');
    case 'staff':
      return p.staff.length ? `${leadsText(p)}${p.staffCounts.coach ? `، ${formatNumber(p.staffCounts.coach)} کوچ` : ''}` : 'هنوز کسی اضافه نشده است.';
    default:
      return '';
  }
};

export default async function AdminProgramPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ published?: string }> }) {
  const { me } = await requireModule('admin', 'admin.programs');
  const [{ id }, { published }] = await Promise.all([params, searchParams]);
  const p = await getAdminProgram(id);
  if (!p) notFound();
  const applicants = p.status === 'draft' ? null : await getProgramApplicants(id, { filter: 'action' }).catch(() => null);
  const [roadmap, programTasks, programReports, projectEvals] = await Promise.all([getProgramRoadmap(id).catch(() => null), getProgramTasks(id).catch(() => null), getProgramReports(id).catch(() => null), getProgramProjectEvaluations(id).catch(() => null)]);
  const canManage = me.adminPermissions.includes('programs.manage');
  const editable = canManage && p.status !== 'archived';
  const isPublic = PUBLIC_PROGRAM_STATUSES.includes(p.status);
  const steps: ProgramStep[] = ['general', 'schedule', 'capacity', 'staff'];
  const facts = [
    { icon: CalendarRange, label: 'ثبت‌نام', value: dayRange(p.applyFrom, p.applyUntil) },
    { icon: CalendarDays, label: 'دوره', value: dayRange(p.startsOn, p.endsOn) },
    { icon: Users, label: 'ظرفیت', value: p.capacity ? `${formatNumber(p.capacity)} شرکت` : null },
    { icon: Wallet, label: 'قیمت', value: priceText(p.priceIrr) },
  ];
  const missing = p.readiness.filter((r) => r.blocking && !r.ok);

  return (
    <div className="space-y-6">
      <BackLink href={PROGRAMS_BASE}>برنامه‌ها و فعالیت‌ها</BackLink>
      {published ? <Alert tone="success" title="برنامه منتشر شد">«{p.title}» حالا در صفحه‌ی برنامه‌های سایت دیده می‌شود.</Alert> : null}
      <Card className="p-5 md:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold md:text-[28px]">{p.title}</h1>
              <ProgramStatusBadge status={p.status} />
            </div>
            {p.summary ? <p className="mt-2 max-w-3xl leading-7 text-muted">{p.summary}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2 md:shrink-0">
            {isPublic ? (
              <Link href={`/programs/${p.slug ?? p.id}`} target="_blank" className={buttonVariants({ variant: 'secondary' })}>
                <ExternalLink aria-hidden /> مشاهده در سایت
              </Link>
            ) : null}
            {editable ? (
              <Link href={setupHref(p.id, 'general')} className={buttonVariants({ variant: p.status === 'draft' ? 'accent' : 'primary' })}>
                <Settings2 aria-hidden /> تنظیم برنامه
              </Link>
            ) : null}
          </div>
        </div>
        <dl className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {facts.map((f) => (
            <div key={f.label} className="flex items-start gap-3">
              <f.icon className="mt-0.5 size-[18px] shrink-0 text-muted" aria-hidden />
              <div className="min-w-0">
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className={cn('text-[15px]', f.value ? 'text-text-strong' : 'text-muted')}>{f.value ?? 'تعیین نشده'}</dd>
              </div>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 md:p-6">
            <h2 className="text-lg font-semibold">تنظیمات برنامه</h2>
            <p className="mt-1 text-sm text-muted">مراحل پذیرش و دوره‌ها همراه با ماژول‌های خودشان به این فهرست اضافه می‌شوند.</p>
            <ul className="mt-4 divide-y divide-border">
              {steps.map((s, i) => {
                const ok = p.readiness.filter((r) => r.step === s && r.blocking).every((r) => r.ok);
                return (
                  <li key={s} className="flex items-center gap-4 py-4">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold', ok ? 'bg-primary text-on-primary' : 'bg-surface-2 text-muted')}>
                      {ok ? <Check className="size-4" aria-hidden /> : toPersianDigits(String(i + 1))}
                      <span className="sr-only">{ok ? 'کامل' : 'ناقص'}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-text-strong">{PROGRAM_STEP_LABELS[s]}</div>
                      <div className="truncate text-sm text-muted">{stepSummary(p, s)}</div>
                    </div>
                    {editable ? (
                      <Link href={setupHref(p.id, s)} className={buttonVariants({ variant: 'ghost', size: 'sm' })} aria-label={`ویرایش ${PROGRAM_STEP_LABELS[s]}`}>
                        ویرایش
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">کارکنان برنامه</h2>
              {editable ? <Link href={setupHref(p.id, 'staff')} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>ویرایش</Link> : null}
            </div>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              {PROGRAM_STAFF_ROLES.map((role) => {
                const list = p.staff.filter((m) => m.role === role);
                return (
                  <section key={role}>
                    <h3 className="text-sm font-medium text-muted">{PROGRAM_STAFF_LABELS[role].many}</h3>
                    {list.length ? (
                      <ul className="mt-2 space-y-2">
                        {list.map((m) => (
                          <li key={m.id} className="flex items-center gap-2.5">
                            <Avatar name={m.fullName} size={32} />
                            <span className="min-w-0 truncate text-[15px] text-text-strong">{m.fullName}</span>
                            {!m.eligible ? <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning">بدون نقش لازم</span> : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-muted">—</p>
                    )}
                  </section>
                );
              })}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <StatusPanel program={p} canManage={canManage} />
          {applicants ? (
            <Card className="p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardCheck className="size-5 text-muted" aria-hidden /> متقاضیان و پذیرش</h2>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {([['نیاز به اقدام', applicants.counts.action], ['در جریان', applicants.counts.in_progress], ['اعلام‌شده', applicants.counts.announced]] as const).map(([label, v]) => (
                  <div key={label} className="rounded-control bg-surface-2 px-2 py-2.5">
                    <dd className={`text-xl font-bold tabular ${label === 'نیاز به اقدام' && v ? 'text-warning' : 'text-text-strong'}`}>{formatNumber(v)}</dd>
                    <dt className="text-[12.5px] text-muted">{label}</dt>
                  </div>
                ))}
              </dl>
              <Link href={applicantsHref(p.id)} className={cn(buttonVariants({ variant: applicants.counts.action ? 'primary' : 'secondary' }), 'mt-4 w-full')}>
                دیدن متقاضیان <ChevronLeft className="size-4" aria-hidden />
              </Link>
            </Card>
          ) : null}
          {roadmap ? (
            <Card className="p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><MapPinned className="size-5 text-muted" aria-hidden /> نقشه‌ی راه برنامه</h2>
              <p className="mt-2 text-sm leading-7 text-muted">
                {roadmap.phases.length
                  ? `${toPersianDigits(String(roadmap.phases.length))} فاز، ${toPersianDigits(String(roadmap.phases.reduce((s, x) => s + x.milestones.length, 0)))} نقطه‌ی عطف.${roadmap.companyRoadmaps ? ` ${toPersianDigits(String(roadmap.companyRoadmaps))} شرکت نقشه‌ی راه خودشان را دارند.` : ''}`
                  : 'هنوز تعریف نشده است؛ هر شرکت پذیرفته‌شده نسخه‌ای از آن را می‌گیرد.'}
              </p>
              <Link href={`${PROGRAMS_BASE}/${p.id}/roadmap`} className={cn(buttonVariants({ variant: editable && !roadmap.phases.length ? 'primary' : 'secondary' }), 'mt-4 w-full')}>
                {editable ? (roadmap.phases.length ? 'ویرایش نقشه‌ی راه' : 'تعریف نقشه‌ی راه') : 'دیدن نقشه‌ی راه'} <ChevronLeft className="size-4" aria-hidden />
              </Link>
            </Card>
          ) : null}
          {programTasks ? (
            <Card className="p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><ListChecks className="size-5 text-muted" aria-hidden /> وظایف برنامه</h2>
              <p className="mt-2 text-sm leading-7 text-muted">
                {programTasks.tasks.length
                  ? `${toPersianDigits(String(programTasks.tasks.length))} وظیفه‌ی از پیش تعریف‌شده که کوچ‌ها به شرکت‌ها محول می‌کنند.`
                  : 'هنوز وظیفه‌ای تعریف نشده است؛ کوچ‌ها وظایف را خودشان هم می‌سازند.'}
              </p>
              <Link href={`${PROGRAMS_BASE}/${p.id}/tasks`} className={cn(buttonVariants({ variant: 'secondary' }), 'mt-4 w-full')}>
                {editable ? (programTasks.tasks.length ? 'ویرایش وظایف' : 'تعریف وظایف') : 'دیدن وظایف'} <ChevronLeft className="size-4" aria-hidden />
              </Link>
            </Card>
          ) : null}
          {programReports ? (
            <Card className="p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><FileBarChart className="size-5 text-muted" aria-hidden /> گزارش‌های دوره‌ای</h2>
              <p className="mt-2 text-sm leading-7 text-muted">
                {programReports.activities.length
                  ? `${toPersianDigits(String(programReports.activities.length))} گزارش با مهلت و یادآور که شرکت‌ها می‌فرستند و کوچ‌ها بررسی می‌کنند.`
                  : 'هنوز گزارشی زمان‌بندی نشده است؛ با فرم «گزارش شرکت» تعریف کنید.'}
              </p>
              <Link href={`${PROGRAMS_BASE}/${p.id}/reports`} className={cn(buttonVariants({ variant: 'secondary' }), 'mt-4 w-full')}>
                {editable ? (programReports.activities.length ? 'ویرایش گزارش‌ها' : 'زمان‌بندی گزارش‌ها') : 'دیدن گزارش‌ها'} <ChevronLeft className="size-4" aria-hidden />
              </Link>
            </Card>
          ) : null}
          {projectEvals ? (
            <Card className="p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><FolderKanban className="size-5 text-muted" aria-hidden /> ارزیابی پروژه و عملکرد</h2>
              <p className="mt-2 text-sm leading-7 text-muted">
                {!projectEvals.form
                  ? 'فرم ارزیابی پروژه تعیین نشده است؛ تا تعیین نشود، کوچ‌ها نمی‌توانند از شورا ارزیابی بخواهند.'
                  : `فرم «${projectEvals.form.templateName}». ${toPersianDigits(String(projectEvals.evaluations.filter((e) => e.status === 'open').length))} درخواست باز، ${toPersianDigits(String(projectEvals.evaluations.filter((e) => e.status === 'completed').length))} نتیجه‌دار.`}
              </p>
              <Link href={`${PROGRAMS_BASE}/${p.id}/evaluations`} className={cn(buttonVariants({ variant: editable && !projectEvals.form ? 'primary' : 'secondary' }), 'mt-4 w-full')}>
                {editable && !projectEvals.form ? 'تعیین فرم ارزیابی' : 'دیدن ارزیابی‌ها'} <ChevronLeft className="size-4" aria-hidden />
              </Link>
            </Card>
          ) : null}
          {p.status === 'draft' ? (
            <Card className="p-5 md:p-6">
              <h2 className="text-lg font-semibold">آمادگی برای انتشار</h2>
              {missing.length ? (
                <ul className="mt-3 space-y-2 text-sm">
                  {missing.map((m) => (
                    <li key={m.key} className="flex items-start gap-2">
                      <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                      {editable ? <Link href={setupHref(p.id, m.step)} className="text-link hover:underline">{m.label}</Link> : m.label}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 flex items-center gap-2 text-sm text-success"><Check className="size-4" aria-hidden /> همه‌ی موارد لازم کامل است.</p>
              )}
            </Card>
          ) : null}
          {p.status === 'archived' ? <Alert tone="warning" title="بایگانی‌شده">این برنامه فقط‌خواندنی است. سوابق آن حفظ شده است.</Alert> : null}
          <Card className="p-5 md:p-6">
            <h2 className="text-lg font-semibold">تاریخچه</h2>
            <p className="mt-1 text-sm text-muted">تغییرات این برنامه، از گزارش رویدادها.</p>
            <div className="mt-5">
              <ProgramActivityList items={p.activity} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
