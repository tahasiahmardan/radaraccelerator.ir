import { MENTORSHIP_STATUS_LABELS, MENTORSHIP_STATUSES, type MentorCompanyView, type MentorshipStatus } from '@radar/contracts';
import { Alert, buttonVariants, Card, cn, StatePanel } from '@radar/ui';
import { Building2, ClipboardCheck, Handshake, Plus, UserRound } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackLink } from '@/components/admin/users/bits';
import { calendarOf } from '@/components/calendar/dates';
import { GatePage } from '@/components/workspace/gate-page';
import { companyNextStep, requireModule } from '@/components/workspace/workspace-route';
import {
  getCoachMentors,
  getCoachMentorshipCompanies,
  getCompanyMentorship,
  getMentorCompanies,
  getMentorProfile,
  getMentorshipRequest,
  getMentorshipRequests,
} from '@/lib/server-api';
import { day, Failed, MentorCardView, n, RequestRows } from './bits';
import { ProfileForm, RecommendForm, RequestForm } from './forms';
import { MENTOR_PROFILE_HREF, MENTORS_HREF, MENTORSHIP_API, NEW_RECOMMENDATION_HREF, REQUESTS_HOME, type MentorshipKind } from './paths';
import { RequestDetail } from './request-detail';
import { CoachMeetingsTabs, CommunicationTabs, MentorSessionsTabs } from './tabs';

/** Server pages of mentorship (6.4a, P-49): company, mentor and coach. */

const UUID = /^[0-9a-f-]{36}$/i;

function Header({ title, lead, actions }: { title: string; lead: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold md:text-[28px]">{title}</h1>
        <p className="mt-1 max-w-3xl text-muted">{lead}</p>
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

const COMPANY_TITLE = 'ارتباطات و منتورینگ';

/** Registered companies see why the module is locked; applicants and graduates read only (limited). */
async function companyGate() {
  const { me, item } = await requireModule('company', 'company.communication', ['active', 'limited', 'locked']);
  return { me, item, gate: item.state === 'locked' ? <GatePage item={item} next={await companyNextStep()} /> : null };
}

function StatusFilter({ base, status }: { base: string; status?: MentorshipStatus }) {
  const opts: { key: string; label: string; href: string }[] = [{ key: '', label: 'همه', href: base }, ...MENTORSHIP_STATUSES.map((s) => ({ key: s, label: MENTORSHIP_STATUS_LABELS[s], href: `${base}?status=${s}` }))];
  return (
    <div role="group" aria-label="وضعیت" className="flex flex-wrap gap-2">
      {opts.map((o) => (
        <Link key={o.key} href={o.href} aria-current={(status ?? '') === o.key ? 'true' : undefined} className={cn('inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors', (status ?? '') === o.key ? 'border-primary bg-primary/15 font-medium text-text-strong' : 'border-border text-muted hover:bg-surface-2')}>
          {o.label}
        </Link>
      ))}
    </div>
  );
}
const asStatus = (s?: string) => ((MENTORSHIP_STATUSES as readonly string[]).includes(s ?? '') ? (s as MentorshipStatus) : undefined);

// ─── Company ──────────────────────────────────────────────────────────────────

export async function CompanyMentors({ mentor }: { mentor?: string }) {
  const { item, gate } = await companyGate();
  if (gate) return gate;
  const view = await getCompanyMentorship().catch(() => null);
  return (
    <div className="space-y-6">
      <Header title={COMPANY_TITLE} lead="منتورهای برنامه‌ی شما با حوزه‌های تخصص و سابقه‌شان. منتور مناسب را انتخاب کنید یا از کوچ‌ها پیشنهاد بخواهید." />
      <CommunicationTabs active="mentors" mentors={item.state === 'active'} />
      {!view ? <Failed what="منتورها" /> : !view.canRequest ? (
        <Alert tone="info" title="فهرست منتورها برای شرکت‌های در حال اجرای برنامه است">درخواست‌های قبلی شما در «درخواست‌های منتورینگ» دیده می‌شوند.</Alert>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
          <div className="min-w-0">
            {view.mentors.length ? (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {view.mentors.map((m) => (
                  <li key={m.id}>
                    <MentorCardView m={m} action={m.profile?.available !== false ? <Link href={`${MENTORS_HREF.company}?mentor=${m.id}#request`} className="font-medium text-link hover:underline">درخواست از این منتور</Link> : null} />
                  </li>
                ))}
              </ul>
            ) : (
              <Card><StatePanel icon={<UserRound aria-hidden />} title="هنوز منتوری برای برنامه‌ی شما ثبت نشده" description="می‌توانید درخواست را بفرستید تا کوچ‌ها منتور مناسب را پیشنهاد دهند." /></Card>
            )}
          </div>
          <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
            <RequestForm mentors={view.mentors} preset={mentor} />
          </div>
        </div>
      )}
    </div>
  );
}

export async function CompanyRequests() {
  const { item, gate } = await companyGate();
  if (gate) return gate;
  const view = await getCompanyMentorship().catch(() => null);
  return (
    <div className="space-y-6">
      <Header
        title={COMPANY_TITLE}
        lead="درخواست‌های منتورینگ شرکت شما، پیشنهادهای کوچ، تصمیم‌ها و جلسه‌های زمان‌بندی‌شده."
        actions={view?.canRequest ? <Link href={`${MENTORS_HREF.company}#request`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> درخواست منتورینگ</Link> : null}
      />
      <CommunicationTabs active="mentorship" mentors={item.state === 'active'} />
      {item.state === 'limited' ? <Alert tone="info" title="فقط مشاهده">درخواست تازه‌ی منتورینگ برای شرکت‌های در حال اجرای برنامه است.</Alert> : null}
      {view ? (
        <RequestRows kind="company" rows={view.requests} empty={{ title: 'هنوز درخواست منتورینگی ندارید', text: view.canRequest ? 'از «منتورها» منتور مناسب را پیدا کنید و درخواست بفرستید.' : 'درخواست‌ها پس از شروع برنامه این‌جا دیده می‌شوند.' }} />
      ) : <Failed what="درخواست‌ها" />}
    </div>
  );
}

async function detail<T extends import('@radar/contracts').MentorshipRequestView>(kind: MentorshipKind, id: string) {
  if (!UUID.test(id)) notFound();
  try {
    const r = await getMentorshipRequest<T>(MENTORSHIP_API[kind], id);
    if (!r) notFound();
    return r;
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    return null;
  }
}

function DetailFrame({ kind, children }: { kind: MentorshipKind; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <BackLink href={REQUESTS_HOME[kind]}>{kind === 'mentor' ? 'درخواست‌های منتورینگ' : kind === 'coach' ? 'هماهنگی منتورینگ' : 'درخواست‌های منتورینگ'}</BackLink>
      {children}
    </div>
  );
}

export async function CompanyRequest({ id }: { id: string }) {
  const { me, gate } = await companyGate();
  if (gate) return gate;
  const r = await detail('company', id);
  return <DetailFrame kind="company">{r ? <RequestDetail kind="company" initial={r} cal={calendarOf(me)} /> : <Failed what="درخواست" />}</DetailFrame>;
}

// ─── Mentor ───────────────────────────────────────────────────────────────────

export async function MentorRequests({ status }: { status?: string }) {
  await requireModule('mentor', 'mentor.sessions');
  const s = asStatus(status);
  const [rows, profile] = await Promise.all([getMentorshipRequests(MENTORSHIP_API.mentor, s).catch(() => null), getMentorProfile().catch(() => undefined)]);
  return (
    <div className="space-y-6">
      <Header title="منتورینگ و جلسات" lead="درخواست‌هایی که شرکت‌ها یا کوچ‌ها برای شما فرستاده‌اند. درخواست را بپذیرید یا با دلیل رد کنید، جلسه بگذارید و گزارش جلسه را ثبت کنید." actions={<Link href={MENTOR_PROFILE_HREF} className={buttonVariants({ variant: 'secondary' })}><UserRound aria-hidden /> پروفایل حرفه‌ای</Link>} />
      <MentorSessionsTabs active="requests" />
      {profile === null ? (
        <Alert tone="warning" title="پروفایل حرفه‌ای شما هنوز تکمیل نشده">
          <p className="text-sm">شرکت‌ها منتورها را با حوزه‌ی تخصص و سابقه‌شان انتخاب می‌کنند. <Link href={MENTOR_PROFILE_HREF} className="font-medium text-link hover:underline">تکمیل پروفایل</Link></p>
        </Alert>
      ) : null}
      <StatusFilter base={REQUESTS_HOME.mentor} status={s} />
      {rows ? <RequestRows kind="mentor" rows={rows} empty={{ title: s ? 'درخواستی با این وضعیت ندارید' : 'هنوز درخواست منتورینگی برای شما نیامده', text: 'درخواست‌های شرکت‌ها و پیشنهادهای کوچ‌ها این‌جا دیده می‌شوند.' }} /> : <Failed what="درخواست‌ها" />}
    </div>
  );
}

/** What the mentor needs to know about the company (Mentor §3.4): business, team and its periodic reports. */
function CompanyContext({ c }: { c: MentorCompanyView['context'] }) {
  const facts = [['حوزه‌ی فعالیت', c.sector], ['شهر', c.city], ['وضعیت صادرات', c.exportStatus]].filter((x): x is [string, string] => !!x[1]);
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Building2 className="size-5 text-muted" aria-hidden /> درباره‌ی شرکت</h2>
      {facts.length ? (
        <dl className="mt-3 space-y-2 text-sm">
          {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-end font-medium text-text-strong">{v}</dd></div>)}
        </dl>
      ) : null}
      {c.products ? <><h3 className="mt-4 text-sm font-semibold">محصولات و خدمات</h3><p className="mt-1 whitespace-pre-line text-sm leading-7">{c.products}</p></> : null}
      <h3 className="mt-4 text-sm font-semibold">تیم</h3>
      {c.team.length ? <ul className="mt-1 space-y-1 text-sm">{c.team.map((t, i) => <li key={i}>{t.name}{t.title ? <span className="text-muted">{`، ${t.title}`}</span> : null}</li>)}</ul> : <p className="mt-1 text-sm text-muted">عضوی ثبت نشده است.</p>}
      <h3 className="mt-4 flex items-center gap-1.5 text-sm font-semibold"><ClipboardCheck className="size-4 text-muted" aria-hidden /> گزارش‌های دوره‌ای</h3>
      {c.reports.length ? (
        <ul className="mt-1 space-y-1.5 text-sm">
          {c.reports.map((x, i) => <li key={i} className="flex flex-wrap justify-between gap-2"><span>{`${x.title} (${n(x.period)} از ${n(x.periods)})`}</span><span className="text-muted">{`${x.status}، ${day(x.dueOn)}`}</span></li>)}
        </ul>
      ) : <p className="mt-1 text-sm text-muted">هنوز گزارشی ثبت نشده است.</p>}
    </Card>
  );
}

export async function MentorRequest({ id }: { id: string }) {
  const { me } = await requireModule('mentor', 'mentor.sessions');
  const r = await detail<MentorCompanyView>('mentor', id);
  return <DetailFrame kind="mentor">{r ? <RequestDetail kind="mentor" initial={r} cal={calendarOf(me)} aside={<CompanyContext c={r.context} />} /> : <Failed what="درخواست" />}</DetailFrame>;
}

export async function MentorCompanies() {
  await requireModule('mentor', 'mentor.companies');
  const rows = await getMentorCompanies().catch(() => null);
  return (
    <div className="space-y-6">
      <Header title="شرکت‌ها و تخصیص‌ها" lead="شرکت‌هایی که منتورینگشان را پذیرفته‌اید، با موضوع، تعداد جلسه‌ها و جلسه‌ی بعد. برای جزئیات شرکت، جلسه‌ها و گزارش‌ها هر ردیف را باز کنید." />
      {rows ? <RequestRows kind="mentor" rows={rows} empty={{ title: 'هنوز منتورینگ فعالی ندارید', text: 'وقتی درخواستی را بپذیرید، شرکت این‌جا دیده می‌شود.' }} /> : <Failed what="شرکت‌ها" />}
    </div>
  );
}

export async function MentorProfilePage() {
  await requireModule('mentor', 'mentor.sessions');
  let profile;
  try {
    profile = await getMentorProfile();
  } catch {
    profile = undefined;
  }
  return (
    <div className="space-y-6">
      <BackLink href={REQUESTS_HOME.mentor}>درخواست‌های منتورینگ</BackLink>
      <Header title="پروفایل حرفه‌ای" lead="شرکت‌ها و کوچ‌ها منتور مناسب را با همین اطلاعات انتخاب می‌کنند: حوزه‌های تخصص، سابقه، تجربه و زبان‌ها." />
      {profile === undefined ? <Failed what="پروفایل" /> : <div className="max-w-3xl"><ProfileForm initial={profile} /></div>}
    </div>
  );
}

// ─── Coach ────────────────────────────────────────────────────────────────────

const COACH_TITLE = 'جلسات و هماهنگی';

export async function CoachRequests({ status }: { status?: string }) {
  await requireModule('coach', 'coach.meetings');
  const s = asStatus(status);
  const rows = await getMentorshipRequests(MENTORSHIP_API.coach, s).catch(() => null);
  return (
    <div className="space-y-6">
      <Header title={COACH_TITLE} lead="درخواست‌های منتورینگ شرکت‌های برنامه‌های شما. برای درخواست‌های بدون منتور، منتور پیشنهاد دهید؛ درخواست‌ها را تأیید یا رد کنید و جلسه‌ی مشترک بگذارید." actions={<Link href={NEW_RECOMMENDATION_HREF} className={buttonVariants({ variant: 'accent' })}><Handshake aria-hidden /> پیشنهاد منتور</Link>} />
      <CoachMeetingsTabs active="mentorship" />
      <StatusFilter base={REQUESTS_HOME.coach} status={s} />
      {rows ? <RequestRows kind="coach" rows={rows} empty={{ title: s ? 'درخواستی با این وضعیت نیست' : 'هنوز درخواست منتورینگی ثبت نشده', text: 'درخواست‌های شرکت‌ها و پیشنهادهای شما این‌جا دیده می‌شوند.' }} /> : <Failed what="درخواست‌ها" />}
    </div>
  );
}

export async function CoachRequest({ id }: { id: string }) {
  const { me } = await requireModule('coach', 'coach.meetings');
  const [r, mentors] = await Promise.all([detail('coach', id), getCoachMentors().catch(() => [])]);
  return <DetailFrame kind="coach">{r ? <RequestDetail kind="coach" initial={r} cal={calendarOf(me)} mentors={mentors} /> : <Failed what="درخواست" />}</DetailFrame>;
}

export async function CoachNewRecommendation({ mentor }: { mentor?: string }) {
  await requireModule('coach', 'coach.meetings');
  const [companies, mentors] = await Promise.all([getCoachMentorshipCompanies().catch(() => null), getCoachMentors().catch(() => null)]);
  return (
    <div className="space-y-6">
      <BackLink href={REQUESTS_HOME.coach}>هماهنگی منتورینگ</BackLink>
      <Header title="پیشنهاد منتور به شرکت" lead="پیشنهاد شما برای منتور فرستاده می‌شود تا بپذیرد یا رد کند؛ شرکت هم آن را در درخواست‌هایش می‌بیند." />
      {!companies || !mentors ? <Failed what="فرم پیشنهاد" /> : !companies.length || !mentors.length ? (
        <Card><StatePanel icon={<Handshake aria-hidden />} title={!companies.length ? 'شرکت در حال اجرای برنامه‌ای ندارید' : 'منتوری برای برنامه‌های شما ثبت نشده'} description="پیشنهاد منتور برای شرکت‌های پذیرفته‌شده و منتورهای همان برنامه است." /></Card>
      ) : <div className="max-w-3xl"><RecommendForm companies={companies} mentors={mentors} preset={mentor} /></div>}
    </div>
  );
}

export async function CoachMentors() {
  await requireModule('coach', 'coach.meetings');
  const mentors = await getCoachMentors().catch(() => null);
  return (
    <div className="space-y-6">
      <Header title={COACH_TITLE} lead="منتورهای برنامه‌های شما با حوزه‌ی تخصص، سابقه و منتورینگ‌های فعالشان." />
      <CoachMeetingsTabs active="mentors" />
      {!mentors ? <Failed what="منتورها" /> : mentors.length ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mentors.map((m) => <li key={m.id}><MentorCardView m={m} action={<Link href={`${NEW_RECOMMENDATION_HREF}?mentor=${m.id}`} className="font-medium text-link hover:underline">پیشنهاد به شرکت</Link>} /></li>)}
        </ul>
      ) : <Card><StatePanel icon={<UserRound aria-hidden />} title="منتوری برای برنامه‌های شما ثبت نشده" description="منتورها را مدیر در کادر برنامه تعریف می‌کند." /></Card>}
    </div>
  );
}

