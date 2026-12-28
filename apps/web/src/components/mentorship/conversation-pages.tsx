import { CONVERSATION_STATUS_LABELS, type CoachCard, type ConversationRow } from '@radar/contracts';
import { Alert, Avatar, Badge, buttonVariants, Card, cn, StatePanel } from '@radar/ui';
import { ChevronLeft, MessagesSquare, Plus, UserRound } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackLink } from '@/components/admin/users/bits';
import { GatePage } from '@/components/workspace/gate-page';
import { companyNextStep, requireModule } from '@/components/workspace/workspace-route';
import { formatJalaliDateTime } from '@/lib/format';
import { getCoachAwaiting, getCoachConversations, getCoachMentorshipCompanies, getCoachProfile, getCompanyCoach, getConversation } from '@/lib/server-api';
import { Failed, n, ProfileFacts } from './bits';
import { ConversationThread, StartConversation } from './conversation';
import { COACH_PROFILE_HREF, CONVERSATION_HOME } from './paths';
import { ProfileForm } from './forms';
import { CoachMeetingsTabs, CommunicationTabs } from './tabs';

/** Server pages of coach information and conversations (6.4c, P-51). */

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

function Rows({ side, rows, empty }: { side: 'company' | 'coach'; rows: ConversationRow[]; empty: { title: string; text: string } }) {
  if (!rows.length) return <Card><StatePanel icon={<MessagesSquare aria-hidden />} title={empty.title} description={empty.text} /></Card>;
  return (
    <Card className="min-w-0 overflow-hidden p-0">
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`${CONVERSATION_HOME[side]}/${r.id}`} className="group flex items-center gap-3 px-5 py-4 hover:bg-surface-2/60">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-text-strong">{r.subject}</span>
                  {r.status === 'resolved' ? <Badge tone="success" dot>{CONVERSATION_STATUS_LABELS.resolved}</Badge> : r.awaitingCoach ? <Badge tone="warning" dot>{side === 'coach' ? 'منتظر پاسخ شما' : 'منتظر پاسخ کوچ'}</Badge> : <Badge tone="primary" dot>{side === 'coach' ? 'پاسخ داده شد' : 'کوچ پاسخ داد'}</Badge>}
                </span>
                <span className="mt-1 block text-[13px] text-muted">{[side === 'coach' ? r.company.name : null, `${n(r.messages)} پیام`, `آخرین پیام ${formatJalaliDateTime(new Date(r.lastMessageAt))}`].filter(Boolean).join('، ')}</span>
              </span>
              <ChevronLeft className="size-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function CoachCardView({ c }: { c: CoachCard }) {
  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start gap-3">
        <Avatar name={c.name} size={48} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-text-strong">{c.name}</h3>
          <p className="mt-0.5 text-sm text-muted">{c.profile?.headline ?? 'کوچ برنامه'}</p>
        </div>
        {c.assigned ? <Badge tone="primary">کوچ تیم شما</Badge> : null}
      </div>
      {c.profile ? <ProfileFacts p={c.profile} /> : null}
      {c.profile?.bio ? <p className="line-clamp-4 text-sm leading-7">{c.profile.bio}</p> : null}
    </Card>
  );
}

// ─── Company ──────────────────────────────────────────────────────────────────

export async function CompanyCoach() {
  const { item } = await requireModule('company', 'company.communication', ['active', 'limited', 'locked']);
  if (item.state === 'locked') return <GatePage item={item} next={await companyNextStep()} />;
  const view = await getCompanyCoach().catch(() => null);
  const anyAssigned = view?.coaches.some((c) => c.assigned);
  return (
    <div className="space-y-6">
      <Header title="ارتباطات و منتورینگ" lead="کوچ‌های برنامه‌ی شما و گفت‌وگو با آن‌ها: پرسش بپرسید، مشکل را مطرح کنید و پیگیری‌ها را همین‌جا دنبال کنید." />
      <CommunicationTabs active="coach" mentors={item.state === 'active'} />
      {!view ? <Failed what="کوچ‌ها" /> : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">{anyAssigned ? 'کوچ تیم شما' : 'کوچ‌های برنامه'}</h2>
            {view.coaches.length ? (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{view.coaches.map((c) => <li key={c.id}><CoachCardView c={c} /></li>)}</ul>
            ) : <Card><StatePanel icon={<UserRound aria-hidden />} title="هنوز کوچی برای برنامه‌ی شما ثبت نشده" description="وقتی مدیر کوچ‌ها را تعیین کند، این‌جا دیده می‌شوند." /></Card>}
            {view.coaches.length && !anyAssigned ? <p className="text-sm text-muted">کوچ مخصوص تیم شما هنوز تعیین نشده است؛ همه‌ی کوچ‌های برنامه پیام‌ها را می‌بینند.</p> : null}
          </section>
          {!view.canWrite ? <Alert tone="info" title="فقط مشاهده">گفت‌وگوی تازه با کوچ‌ها برای شرکت‌های در حال اجرای برنامه است؛ سابقه‌ی گفت‌وگوها می‌ماند.</Alert> : null}
          <div className={cn('grid grid-cols-1 gap-6', view.canWrite && 'xl:grid-cols-[1fr_400px]')}>
            <section className="min-w-0 space-y-3">
              <h2 className="text-lg font-semibold">گفت‌وگوها</h2>
              <Rows side="company" rows={view.conversations} empty={{ title: 'هنوز گفت‌وگویی ندارید', text: view.canWrite ? 'پرسش یا موضوع خود را بفرستید تا کوچ‌ها پاسخ دهند.' : 'گفت‌وگوها پس از شروع برنامه این‌جا دیده می‌شوند.' }} />
            </section>
            {view.canWrite ? <div className="min-w-0 xl:sticky xl:top-20 xl:self-start"><StartConversation side="company" /></div> : null}
          </div>
        </>
      )}
    </div>
  );
}

async function loadConversation(side: 'company' | 'coach', id: string) {
  if (!UUID.test(id)) notFound();
  try {
    const c = await getConversation(side === 'company' ? '/workspace/company/coach/conversations' : '/coach/conversations', id);
    if (!c) notFound();
    return c;
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    return null;
  }
}

function ConversationFrame({ side, c }: { side: 'company' | 'coach'; c: Awaited<ReturnType<typeof loadConversation>> }) {
  return (
    <div className="space-y-6">
      <BackLink href={CONVERSATION_HOME[side]}>{side === 'company' ? 'کوچ و گفت‌وگو' : 'گفت‌وگو با شرکت‌ها'}</BackLink>
      {!c ? <Failed what="گفت‌وگو" /> : (
        <>
          <div className="min-w-0">
            {c.status === 'resolved' ? <Badge tone="success" dot>{CONVERSATION_STATUS_LABELS.resolved}</Badge> : <Badge tone={c.awaitingCoach ? 'warning' : 'primary'} dot>{c.awaitingCoach ? 'منتظر پاسخ کوچ' : 'باز'}</Badge>}
            <h1 className="mt-2 text-2xl font-bold md:text-[28px]">{c.subject}</h1>
            <p className="mt-1 text-muted">{[side === 'coach' ? c.company.name : null, c.program.name, c.startedBy === 'coach' ? 'شروع از طرف کوچ' : 'شروع از طرف شرکت'].filter(Boolean).join('، ')}</p>
          </div>
          <div className="max-w-4xl"><ConversationThread side={side} initial={c} /></div>
        </>
      )}
    </div>
  );
}

export async function CompanyConversation({ id }: { id: string }) {
  const { item } = await requireModule('company', 'company.communication', ['active', 'limited', 'locked']);
  if (item.state === 'locked') return <GatePage item={item} next={await companyNextStep()} />;
  return <ConversationFrame side="company" c={await loadConversation('company', id)} />;
}

// ─── Coach ────────────────────────────────────────────────────────────────────

const FILTERS = [
  { key: 'awaiting', label: 'منتظر پاسخ' },
  { key: 'open', label: 'باز' },
  { key: 'resolved', label: 'حل شد' },
  { key: 'all', label: 'همه' },
] as const;

export async function CoachConversations({ filter }: { filter?: string }) {
  await requireModule('coach', 'coach.meetings');
  const f = FILTERS.some((x) => x.key === filter) ? filter! : 'awaiting';
  const [rows, awaiting] = await Promise.all([getCoachConversations(f === 'all' ? undefined : f).catch(() => null), getCoachAwaiting().catch(() => null)]);
  return (
    <div className="space-y-6">
      <Header
        title="جلسات و هماهنگی"
        lead="پرسش‌ها و موضوع‌هایی که شرکت‌های برنامه‌های شما مطرح کرده‌اند. همه‌ی کوچ‌های برنامه گفت‌وگوها را می‌بینند و می‌توانند پاسخ دهند."
        actions={
          <>
            <Link href={COACH_PROFILE_HREF} className={buttonVariants({ variant: 'secondary' })}><UserRound aria-hidden /> پروفایل حرفه‌ای</Link>
            <Link href={`${CONVERSATION_HOME.coach}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> گفت‌وگوی تازه</Link>
          </>
        }
      />
      <CoachMeetingsTabs active="messages" awaiting={awaiting?.count} />
      <div role="group" aria-label="وضعیت" className="flex flex-wrap gap-2">
        {FILTERS.map((o) => (
          <Link key={o.key} href={`${CONVERSATION_HOME.coach}?filter=${o.key}`} aria-current={f === o.key ? 'true' : undefined} className={cn('inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors', f === o.key ? 'border-primary bg-primary/15 font-medium text-text-strong' : 'border-border text-muted hover:bg-surface-2')}>
            {o.label}
          </Link>
        ))}
      </div>
      {rows ? <Rows side="coach" rows={rows} empty={{ title: f === 'awaiting' ? 'پیامی منتظر پاسخ نیست' : 'گفت‌وگویی با این وضعیت نیست', text: 'پیام‌های تازه‌ی شرکت‌ها این‌جا دیده می‌شوند.' }} /> : <Failed what="گفت‌وگوها" />}
    </div>
  );
}

export async function CoachConversation({ id }: { id: string }) {
  await requireModule('coach', 'coach.meetings');
  return <ConversationFrame side="coach" c={await loadConversation('coach', id)} />;
}

export async function CoachNewConversation({ company }: { company?: string }) {
  await requireModule('coach', 'coach.meetings');
  const companies = await getCoachMentorshipCompanies().catch(() => null);
  const unique = companies ? [...new Map(companies.map((c) => [c.id, { id: c.id, name: c.name }])).values()] : null;
  return (
    <div className="space-y-6">
      <BackLink href={CONVERSATION_HOME.coach}>گفت‌وگو با شرکت‌ها</BackLink>
      <Header title="گفت‌وگوی تازه" lead="برای یکی از شرکت‌های در حال اجرای برنامه‌هایتان پیام بفرستید؛ پاسخ‌ها همین‌جا می‌آیند." />
      {!unique ? <Failed what="فهرست شرکت‌ها" /> : unique.length ? (
        <div className="max-w-3xl"><StartConversation side="coach" companies={unique} preset={company} /></div>
      ) : <Card><StatePanel icon={<MessagesSquare aria-hidden />} title="شرکت در حال اجرای برنامه‌ای ندارید" description="گفت‌وگو با شرکت‌های پذیرفته‌شده‌ی برنامه‌های شماست." /></Card>}
    </div>
  );
}

export async function CoachProfilePage() {
  await requireModule('coach', 'coach.meetings');
  let profile;
  try {
    profile = await getCoachProfile();
  } catch {
    profile = undefined;
  }
  return (
    <div className="space-y-6">
      <BackLink href={CONVERSATION_HOME.coach}>گفت‌وگو با شرکت‌ها</BackLink>
      <Header title="پروفایل حرفه‌ای" lead="شرکت‌ها کوچ تیمشان را با همین اطلاعات می‌شناسند: عنوان، حوزه‌های تخصص، سابقه و زبان‌ها." />
      {profile === undefined ? <Failed what="پروفایل" /> : <div className="max-w-3xl"><ProfileForm initial={profile} role="coach" /></div>}
    </div>
  );
}
