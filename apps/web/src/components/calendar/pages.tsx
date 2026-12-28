import { Alert, buttonVariants, Card } from '@radar/ui';
import { Plus, Tags } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackLink } from '@/components/admin/users/bits';
import { AdminProgramsTabs } from '@/components/learning/bits';
import { CoachMeetingsTabs, CommunicationTabs, MentorSessionsTabs } from '@/components/mentorship/tabs';
import { GatePage } from '@/components/workspace/gate-page';
import { companyNextStep, requireModule } from '@/components/workspace/workspace-route';
import { getCalendar, getCalendarEvent, getCalendarOptions, getMeetingRecord } from '@/lib/server-api';
import { CalendarBoard } from './board';
import { calendarOf, isYmd, rangeFor, today, VIEWS, type CalendarMode } from './dates';
import { EventDetail } from './event-detail';
import { EventForm } from './event-form';
import { MeetingRecordCard } from './meeting-record';
import { CALENDAR_API, CALENDAR_HOME, EVENT_TYPES_HREF, eventHref, newEventHref, type CalendarKind } from './paths';

/** Server pages of the calendar, shared by every workspace (6.3, P-47, P-48). */

export type CalendarSearch = { view?: string; date?: string; program?: string; company?: string; type?: string; person?: string; status?: string; conflicts?: string; tasks?: string };

const UUID = /^[0-9a-f-]{36}$/i;
const NAV = {
  admin: ['admin', 'admin.programs'],
  coach: ['coach', 'coach.meetings'],
  // Evaluators share the mentor workspace without «منتورینگ و جلسات»; council has no calendar module (P-48).
  mentor: ['mentor', 'mentor.dashboard'],
  council: ['council', 'council.dashboard'],
  company: ['company', 'company.communication'],
} as const;
/** The company reads its calendar as an applicant or graduate too (limited); planning stays with the API (P-48). */
const gate = (kind: CalendarKind) => requireModule(NAV[kind][0], NAV[kind][1], kind === 'company' ? ['active', 'limited'] : ['active']);

const TEXT: Record<CalendarKind, { title: string; lead: string }> = {
  admin: { title: 'برنامه‌ها و فعالیت‌ها', lead: 'تقویم یکپارچه‌ی پلتفرم: جلسه‌ها، مصاحبه‌ها، ارزیابی‌ها و کلاس‌های همه‌ی برنامه‌ها، با مهلت وظایف شرکت‌ها.' },
  coach: { title: 'جلسات و هماهنگی', lead: 'رویدادهای برنامه‌های شما، از جمله جلسه‌های کوچ‌های دیگر، و مهلت وظایف شرکت‌ها؛ رویدادهای خودتان را می‌سازید و مدیریت می‌کنید.' },
  mentor: { title: 'منتورینگ و جلسات', lead: 'جلسه‌های منتورینگ و ارزیابی که در آن‌ها حضور دارید یا مسئولشان هستید، پیش رو و گذشته، با وضعیت و تغییراتشان.' },
  council: { title: 'تقویم جلسات', lead: 'مصاحبه‌های نهایی پذیرش، جلسه‌های ارزیابی پروژه و عملکرد و رویدادهای شورا که شما در آن‌ها حضور دارید.' },
  company: { title: 'ارتباطات و منتورینگ', lead: 'جلسه‌ها، مصاحبه‌ها، کلاس‌ها و مهلت وظایف شرکت شما در یک تقویم.' },
};
const calOf = calendarOf;
const id = (v?: string) => (v && UUID.test(v) ? v : undefined);

function Failed({ what }: { what: string }) {
  return (
    <Card role="alert" className="px-6 py-14 text-center">
      <div className="font-semibold text-text-strong">{what} بارگذاری نشد</div>
      <p className="mt-1 text-sm text-muted">اتصال را بررسی کنید و صفحه را دوباره باز کنید.</p>
    </Card>
  );
}

function Header({ kind, actions }: { kind: CalendarKind; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold md:text-[28px]">{TEXT[kind].title}</h1>
        <p className="mt-1 max-w-3xl text-muted">{TEXT[kind].lead}</p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export async function CalendarHome({ kind, search }: { kind: CalendarKind; search: CalendarSearch }) {
  if (kind === 'company') {
    // Registered companies see why meetings are locked and their next step, like every gated company module.
    const { item } = await requireModule('company', 'company.communication', ['active', 'limited', 'locked']);
    if (item.state === 'locked') return <GatePage item={item} next={await companyNextStep()} />;
  }
  const { me, item, nav } = await gate(kind);
  const cal = calOf(me);
  const mode: CalendarMode = (VIEWS as readonly string[]).includes(search.view ?? '') ? (search.view as CalendarMode) : 'month';
  const anchor = isYmd(search.date) ? search.date : today();
  const r = rangeFor(mode, anchor, cal);
  const view = await getCalendar(CALENDAR_API[kind], {
    from: r.from,
    to: r.to,
    programId: id(search.program),
    companyId: id(search.company),
    typeId: id(search.type),
    personId: id(search.person),
    status: ['scheduled', 'completed', 'cancelled'].includes(search.status ?? '') ? search.status : undefined,
    conflicts: search.conflicts === '1' ? '1' : undefined,
    tasks: search.tasks === '0' ? '0' : undefined,
  }).catch(() => null);
  const actions = (
    <>
      {view?.canManageTypes ? <Link href={EVENT_TYPES_HREF} className={buttonVariants({ variant: 'secondary' })}><Tags aria-hidden /> نوع‌های رویداد</Link> : null}
      {view?.canCreate ? <Link href={newEventHref(kind, mode === 'day' ? anchor : undefined)} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> رویداد تازه</Link> : null}
    </>
  );
  return (
    <div className="space-y-6">
      <Header kind={kind} actions={actions} />
      {kind === 'admin' ? <AdminProgramsTabs active="calendar" /> : null}
      {kind === 'company' ? <CommunicationTabs active="calendar" mentors={item.state === 'active'} /> : null}
      {kind === 'coach' ? <CoachMeetingsTabs active="calendar" /> : null}
      {/* Evaluators share this calendar but have no mentoring module (P-48). */}
      {kind === 'mentor' && nav.items.some((i) => i.key === 'mentor.sessions' && i.state === 'active') ? <MentorSessionsTabs active="calendar" /> : null}
      {kind === 'company' && item.state === 'limited' ? (
        <Alert tone="info" title="فقط مشاهده">جلسه‌ها و مصاحبه‌های مربوط به شرکت شما این‌جا دیده می‌شوند؛ ساختن رویداد برای شرکت‌های پذیرفته‌شده‌ی در حال اجرای برنامه است.</Alert>
      ) : null}
      {view ? <CalendarBoard kind={kind} view={view} mode={mode} anchor={anchor} cal={cal} /> : <Failed what="تقویم" />}
    </div>
  );
}

export async function NewEvent({ kind, date }: { kind: CalendarKind; date?: string }) {
  const { me, item } = await gate(kind);
  if (kind === 'company' && item.state !== 'active') redirect(CALENDAR_HOME[kind]);
  const options = await getCalendarOptions(CALENDAR_API[kind]).catch(() => null);
  if (options && (!options.programs.length && options.programRequired)) redirect(CALENDAR_HOME[kind]);
  return (
    <div className="space-y-6">
      <BackLink href={CALENDAR_HOME[kind]}>تقویم</BackLink>
      <div>
        <h1 className="text-2xl font-bold md:text-[28px]">رویداد تازه</h1>
        <p className="mt-1 text-muted">اگر زمان با رویداد دیگری از همین افراد یا شرکت هم‌پوشانی داشته باشد، پیش از ذخیره هشدار می‌گیرید.</p>
      </div>
      {options ? <EventForm kind={kind} options={options} cal={calOf(me)} defaultDay={date} me={me.id} /> : <Failed what="فرم رویداد" />}
    </div>
  );
}

export async function EventPage({ kind, eventId }: { kind: CalendarKind; eventId: string }) {
  const { me } = await gate(kind);
  if (!UUID.test(eventId)) notFound();
  let event;
  let record = null;
  try {
    [event, record] = await Promise.all([getCalendarEvent(CALENDAR_API[kind], eventId), getMeetingRecord(CALENDAR_API[kind], eventId).catch(() => null)]);
  } catch {
    return (
      <div className="space-y-6">
        <BackLink href={CALENDAR_HOME[kind]}>تقویم</BackLink>
        <Failed what="رویداد" />
      </div>
    );
  }
  if (!event) notFound();
  return (
    <div className="space-y-6">
      <BackLink href={CALENDAR_HOME[kind]}>تقویم</BackLink>
      <EventDetail kind={kind} event={event} cal={calOf(me)} />
      {record ? <MeetingRecordCard kind={kind} eventId={event.id} initial={record} /> : null}
    </div>
  );
}

export async function EditEvent({ kind, eventId }: { kind: CalendarKind; eventId: string }) {
  const { me } = await gate(kind);
  if (!UUID.test(eventId)) notFound();
  const [event, options] = await Promise.all([getCalendarEvent(CALENDAR_API[kind], eventId).catch(() => undefined), getCalendarOptions(CALENDAR_API[kind]).catch(() => null)]);
  if (event === null) notFound();
  if (event && !event.canManage) redirect(eventHref(kind, eventId));
  return (
    <div className="space-y-6">
      <BackLink href={eventHref(kind, eventId)}>{event?.title ?? 'رویداد'}</BackLink>
      <div>
        <h1 className="text-2xl font-bold md:text-[28px]">ویرایش رویداد</h1>
        <p className="mt-1 text-muted">هر تغییر با نام شما در سابقه‌ی رویداد می‌ماند؛ برای تغییر زمان، دلیلش را بنویسید.</p>
      </div>
      {event && options ? <EventForm kind={kind} options={options} event={event} cal={calOf(me)} me={me.id} /> : <Failed what="رویداد" />}
    </div>
  );
}
