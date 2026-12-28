import type { CompanyTicketsView, SupportAvailability, TicketRow } from '@radar/contracts';
import { Alert, buttonVariants, Card, cn, StatTile } from '@radar/ui';
import { ChevronLeft, LifeBuoy, MessageSquare, Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/admin/users/bits';
import { Failed } from '@/components/finance/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';
import { ApiError, getCompanyTicket, getCompanyTickets } from '@/lib/server-api';
import { Facts, PriorityBadge, TicketStatusBadge, TicketThread, when } from './bits';
import { CompanyTicketActions, NewTicketForm } from './company-forms';
import { COMPANY_SUPPORT, COMPANY_SUPPORT_NEW, companyTicketFileHref, companyTicketHref } from './paths';

/** Company › «راهنما و پشتیبانی» (Support & Ticketing spec; Company §14 C; 7.2a, P-60). */

const n = (v: number) => toPersianDigits(String(v));
const ALLOW = ['active', 'limited', 'archived'] as const;

function Header({ title, lead, action }: { title: string; lead: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold md:text-[28px]">{title}</h1>
        <p className="mt-1 max-w-3xl text-muted">{lead}</p>
      </div>
      {action}
    </div>
  );
}

export async function CompanySupportPage() {
  await requireModule('company', 'company.profile', ALLOW);
  const v = await getCompanyTickets().catch(() => null);
  return (
    <div className="space-y-6">
      <Header
        title="پشتیبانی"
        lead="سؤال یا مشکلی در کار با رادار دارید؟ تیکت ثبت کنید؛ کارشناسان پشتیبانی همین‌جا پاسخ می‌دهند. همه‌ی اعضای شرکت تیکت‌ها را می‌بینند."
        action={<Link href={COMPANY_SUPPORT_NEW} className={buttonVariants({ variant: 'accent' })}><Plus className="size-4" aria-hidden /> تیکت جدید</Link>}
      />
      {v ? <TicketsBody v={v} /> : <Failed what="تیکت‌ها" />}
    </div>
  );
}

/** Support's working status (spec §7): tickets are always accepted; outside hours they wait for the next period. */
export function Availability({ a }: { a: SupportAvailability | null }) {
  if (!a) return null;
  const next = a.nextOpenAt ? formatJalaliDate(new Date(a.nextOpenAt), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }) : null;
  const until = a.closesAt ? new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tehran' }).format(new Date(a.closesAt)) : null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-[14px] border border-border bg-surface px-4 py-3">
      <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', a.open ? 'bg-success' : 'bg-warning')} aria-hidden />
      <div className="min-w-0 text-[14.5px]">
        <div className="font-medium text-text-strong">
          {a.open ? `پشتیبانی الان پاسخ‌گوست${until ? ` (تا ساعت ${until})` : ''}` : 'الان بیرون از ساعات کاری پشتیبانی است'}
        </div>
        <p className="text-muted">
          {a.open ? 'تیکت شما در صف کارشناسان قرار می‌گیرد.' : next ? `می‌توانید تیکت ثبت کنید؛ از ${next} بررسی می‌شود.` : 'می‌توانید تیکت ثبت کنید؛ در نخستین نوبت کاری بررسی می‌شود.'}
          {a.notice ? <> {a.notice}</> : null}
        </p>
      </div>
    </div>
  );
}

function TicketsBody({ v }: { v: CompanyTicketsView }) {
  const closed = v.tickets.filter((t) => t.status === 'closed').length;
  return (
    <>
      <Availability a={v.availability} />
      {v.counts.waitingYou ? <Alert tone="warning" title={`${n(v.counts.waitingYou)} تیکت منتظر پاسخ شماست`}>پشتیبانی اطلاعات بیشتری خواسته است؛ تیکت را باز کنید و پاسخ دهید.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="تیکت‌های جاری" value={n(v.counts.active)} hint="هنوز بسته نشده‌اند" />
        <StatTile label="منتظر پاسخ شما" value={n(v.counts.waitingYou)} hint={v.counts.waitingYou ? 'پاسخ دهید تا پیگیری ادامه یابد' : 'چیزی منتظر شما نیست'} />
        <StatTile label="بسته‌شده" value={n(closed)} hint={`از ${n(v.tickets.length)} تیکت`} />
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        {v.tickets.length ? (
          <ul className="divide-y divide-border" aria-label="تیکت‌های شرکت">
            {v.tickets.map((t) => <CompanyTicketItem key={t.id} t={t} />)}
          </ul>
        ) : (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-link"><LifeBuoy className="size-6" aria-hidden /></span>
            <div className="mt-3 font-semibold text-text-strong">هنوز تیکتی ثبت نکرده‌اید</div>
            <p className="mt-1 max-w-md text-sm leading-7 text-muted">برای مشکل فنی، پرداخت، دسترسی اعضای تیم یا هر سؤال دیگری درباره‌ی رادار تیکت ثبت کنید.</p>
            <Link href={COMPANY_SUPPORT_NEW} className={buttonVariants({ variant: 'secondary', className: 'mt-4' })}><Plus className="size-4" aria-hidden /> ثبت اولین تیکت</Link>
          </div>
        )}
      </Card>
    </>
  );
}

function CompanyTicketItem({ t }: { t: TicketRow }) {
  return (
    <li>
      <Link href={companyTicketHref(t.id)} className="flex items-center gap-4 px-5 py-4 hover:bg-surface-2/60">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="line-clamp-2 font-medium text-text-strong">{t.subject}</span>
            <PriorityBadge priority={t.priority} quiet />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            <span dir="ltr" className="tabular">{t.number}</span>
            <span>· {t.category}</span>
            <span>· آخرین فعالیت {when(t.lastActivityAt)}</span>
            <span className="inline-flex items-center gap-1">· <MessageSquare className="size-3.5" aria-hidden />{n(t.messages)}<span className="sr-only">پیام</span></span>
          </div>
        </div>
        <TicketStatusBadge status={t.status} side="company" />
        <ChevronLeft className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}

export async function CompanyNewTicketPage() {
  await requireModule('company', 'company.profile', ALLOW);
  const v = await getCompanyTickets().catch(() => null);
  return (
    <div className="space-y-6">
      <BackLink href={COMPANY_SUPPORT}>پشتیبانی</BackLink>
      <Header title="تیکت جدید" lead="هرچه دقیق‌تر بنویسید، پاسخ سریع‌تر و درست‌تر است. پاسخ‌ها در همین بخش و برای همه‌ی اعضای شرکت نمایش داده می‌شود." />
      {v ? (
        <>
          <Availability a={v.availability} />
          <NewTicketForm categories={v.categories} />
        </>
      ) : (
        <Failed what="فرم تیکت" />
      )}
    </div>
  );
}

export async function CompanyTicketPage({ id }: { id: string }) {
  await requireModule('company', 'company.profile', ALLOW);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let t;
  try {
    t = await getCompanyTicket(id);
  } catch (e) {
    if (e instanceof ApiError && e.status === 400) notFound();
    t = undefined;
  }
  if (t === null) notFound();
  return (
    <div className="space-y-6">
      <BackLink href={COMPANY_SUPPORT}>پشتیبانی</BackLink>
      {!t ? (
        <Failed what="تیکت" />
      ) : (
        <>
          <div className="min-w-0">
            <div className="text-sm text-muted" dir="ltr" style={{ textAlign: 'right' }}>{t.number}</div>
            <h1 className="mt-1 text-2xl font-bold md:text-[28px]">{t.subject}</h1>
          </div>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
            <div className="min-w-0 space-y-6">
              {t.status === 'waiting_user' ? <Alert tone="warning" title="پشتیبانی منتظر پاسخ شماست">آخرین پیام را بخوانید و پاسخ دهید تا پیگیری ادامه پیدا کند.</Alert> : null}
              {t.status === 'closed' ? <Alert tone="info" title="این تیکت بسته شده است">{t.rating ? `امتیاز شما: ${n(t.rating.value)} از ۵. ممنون از بازخوردتان.` : 'برای موضوع تازه، تیکت جدید ثبت کنید.'}</Alert> : null}
              <Card className="min-w-0 p-4 md:p-6">
                <TicketThread thread={t.thread} viewer="company" fileHref={(f) => companyTicketFileHref(t.id, f)} />
              </Card>
              <CompanyTicketActions key={`${t.version}-${t.thread.length}`} t={t} />
            </div>
            <div className="order-first self-start xl:order-none">
              <Facts
                rows={[
                  ['وضعیت', <TicketStatusBadge key="s" status={t.status} side="company" />],
                  ['دسته', t.category.name],
                  ['اولویت', <PriorityBadge key="p" priority={t.priority} />],
                  ['کارشناس', t.assigneeName ?? 'هنوز سپرده نشده'],
                  ['ثبت‌کننده', t.createdByName],
                  ['ثبت', when(t.createdAt)],
                  ['آخرین فعالیت', when(t.lastActivityAt)],
                ]}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
