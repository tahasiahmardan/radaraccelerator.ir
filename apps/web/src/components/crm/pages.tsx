import {
  CRM_CATEGORIES,
  CRM_CATEGORY_LABELS,
  CRM_ENTRY_LABELS,
  CRM_STATUS_LABELS,
  CRM_STATUSES,
  type CrmEntryKind,
  type CrmEntryView,
  type CrmListView,
  type CrmRecordView,
  type CrmRow,
  type CrmStatus,
} from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card, cn, Input, Select, StatePanel, Table, TBody, TD, TH, THead, TR } from '@radar/ui';
import { CalendarClock, ChevronLeft, FileText, Globe, Handshake, Mail, MapPin, MessageSquareText, Pencil, Phone, PhoneCall, Plus, Search, SearchX, StickyNote, Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackLink } from '@/components/admin/users/bits';
import { AdminCompaniesTabs } from '@/components/partners/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatJalaliDate, formatJalaliDateTime, formatNumber } from '@/lib/format';
import { getCrmList, getCrmRecord } from '@/lib/server-api';
import { ContactsCard, DocumentUpload, EditRecord, LogEntryForm, NewRecordForm } from './forms';
import { crmBase, crmFileHref, crmHref, crmNewHref, type CrmWorkspace } from './paths';

/** Server pages of the internal CRM (7.3d, P-65; Admin §6.2), shared by the admin and coach workspaces. */

const UUID = /^[0-9a-f-]{36}$/i;
const ymdDay = (ymd: string) => formatJalaliDate(new Date(`${ymd}T12:00:00+03:30`), { dateStyle: 'medium' });
const STATUS_TONE: Record<CrmStatus, 'primary' | 'warning' | 'success' | 'accent' | 'neutral'> = { new: 'primary', contacting: 'warning', active: 'success', on_hold: 'accent', closed: 'neutral' };

export function CrmStatusBadge({ status }: { status: CrmStatus }) {
  return <Badge tone={STATUS_TONE[status]} dot>{CRM_STATUS_LABELS[status]}</Badge>;
}

async function gate(ws: CrmWorkspace) {
  if (ws === 'admin') await requireModule('admin', 'admin.companies');
  else await requireModule('coach', 'coach.companies');
}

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

function CoachCompaniesTabs({ active }: { active: 'companies' | 'crm' }) {
  const tabs = [
    { key: 'companies', label: 'شرکت‌های برنامه', href: '/coach/companies' },
    { key: 'crm', label: 'CRM داخلی', href: '/coach/companies/crm' },
  ] as const;
  return (
    <nav aria-label="بخش‌های شرکت‌ها" className="flex gap-1 overflow-x-auto border-b border-border">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} aria-current={active === t.key ? 'page' : undefined} className={cn('-mb-px flex h-11 shrink-0 items-center border-b-2 px-3 text-[14.5px] transition-colors', active === t.key ? 'border-primary font-semibold text-text-strong' : 'border-transparent text-muted hover:text-text')}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function CompaniesTabs({ ws, active }: { ws: CrmWorkspace; active: 'companies' | 'crm' }) {
  return ws === 'admin' ? <AdminCompaniesTabs active={active} /> : <CoachCompaniesTabs active={active} />;
}

function Failed({ what }: { what: string }) {
  return (
    <Card role="alert" className="px-6 py-14 text-center">
      <div className="font-semibold text-text-strong">{what} بارگذاری نشد</div>
      <p className="mt-1 text-sm text-muted">اتصال را بررسی کنید و صفحه را دوباره باز کنید.</p>
    </Card>
  );
}

// ─── List ─────────────────────────────────────────────────────────────────────

export type CrmSearch = { q?: string; category?: string; status?: string; owner?: string; due?: string; page?: string };

function cleanSearch(sp: CrmSearch): URLSearchParams {
  const q = new URLSearchParams();
  if (sp.q?.trim()) q.set('q', sp.q.trim().slice(0, 80));
  if (sp.category && (CRM_CATEGORIES as readonly string[]).includes(sp.category)) q.set('category', sp.category);
  if (sp.status && (CRM_STATUSES as readonly string[]).includes(sp.status)) q.set('status', sp.status);
  if (sp.owner && (sp.owner === 'me' || sp.owner === 'none' || UUID.test(sp.owner))) q.set('owner', sp.owner);
  if (sp.due === 'overdue' || sp.due === 'week') q.set('due', sp.due);
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  if (page > 1) q.set('page', String(page));
  return q;
}

function Tile({ label, value, href, active, tone }: { label: string; value: number; href: string; active: boolean; tone?: 'danger' }) {
  return (
    <Link href={href} aria-current={active ? 'true' : undefined} className={cn('block rounded-card border bg-surface p-4 transition-colors hover:border-primary', active ? 'border-primary ring-1 ring-primary' : 'border-border')}>
      <div className="text-sm text-muted">{label}</div>
      <div className={cn('mt-1 text-2xl font-bold tabular-nums', tone === 'danger' && value ? 'text-danger' : 'text-text-strong')}>{formatNumber(value)}</div>
    </Link>
  );
}

function FollowUp({ r }: { r: Pick<CrmRow, 'nextFollowUp' | 'overdue'> }) {
  if (!r.nextFollowUp) return <span className="text-muted">—</span>;
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', r.overdue ? 'font-medium text-danger' : 'text-text')}>
      <CalendarClock className="size-4" aria-hidden />
      {ymdDay(r.nextFollowUp)}
      {r.overdue ? <span className="sr-only">(عقب‌افتاده)</span> : null}
    </span>
  );
}

function List({ ws, data, query }: { ws: CrmWorkspace; data: CrmListView; query: URLSearchParams }) {
  const base = crmBase(ws);
  const filtered = [...query.keys()].some((k) => k !== 'page');
  if (!data.rows.length) {
    return filtered ? (
      <StatePanel className="py-14" icon={<SearchX aria-hidden />} title="رابطه‌ای با این مشخصات پیدا نشد" description="جست‌وجو یا فیلترها را تغییر دهید." action={<Link href={base} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>پاک کردن فیلترها</Link>} />
    ) : (
      <StatePanel
        className="py-14"
        icon={<Handshake aria-hidden />}
        title="هنوز رابطه‌ای ثبت نشده است"
        description="سازمان‌ها، نهادها، شرکای بالقوه، حامیان و مخاطبان تجاری رادار را این‌جا ثبت کنید تا پیگیری‌ها و تاریخچه‌ی ارتباط یک‌جا بماند."
        action={data.canEdit ? <Link href={crmNewHref(ws)} className={buttonVariants({ variant: 'accent', size: 'sm' })}><Plus aria-hidden /> رابطه‌ی تازه</Link> : undefined}
      />
    );
  }
  const from = (data.page - 1) * data.pageSize + 1;
  const to = from + data.rows.length - 1;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const pageHref = (p: number) => {
    const sp = new URLSearchParams(query);
    if (p > 1) sp.set('page', String(p));
    else sp.delete('page');
    return sp.size ? `${base}?${sp}` : base;
  };
  const pageLink = (href: string | null, label: string) => {
    const cls = cn(buttonVariants({ variant: 'secondary' }), 'min-w-20');
    return href ? <Link href={href} className={cls}>{label}</Link> : <span aria-disabled className={cn(cls, 'pointer-events-none opacity-50')}>{label}</span>;
  };
  return (
    <>
      <div className="hidden md:block">
        <Table aria-label="روابط">
          <THead>
            <tr>
              <TH>سازمان یا شخص</TH>
              <TH>وضعیت</TH>
              <TH>مسئول</TH>
              <TH>پیگیری بعدی</TH>
              <TH>آخرین فعالیت</TH>
              <TH><span className="sr-only">باز کردن</span></TH>
            </tr>
          </THead>
          <TBody>
            {data.rows.map((r) => (
              <TR key={r.id} className="group relative align-top hover:bg-surface-2/60">
                <TD className="max-w-[320px]">
                  <Link href={crmHref(ws, r.id)} className="font-medium text-text-strong after:absolute after:inset-0 hover:underline">{r.name}</Link>
                  <div className="text-xs text-muted">{[CRM_CATEGORY_LABELS[r.category], r.city, r.contacts ? `${formatNumber(r.contacts)} مخاطب` : null].filter(Boolean).join(' · ')}</div>
                </TD>
                <TD><CrmStatusBadge status={r.status} /></TD>
                <TD className={r.owner ? '' : 'text-muted'}>{r.owner?.name ?? 'بدون مسئول'}</TD>
                <TD><FollowUp r={r} /></TD>
                <TD className="whitespace-nowrap text-muted">{formatJalaliDate(new Date(r.lastActivityAt), { dateStyle: 'medium' })}</TD>
                <TD className="w-10 text-end text-muted"><ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden /></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <ul className="divide-y divide-border md:hidden" aria-label="روابط">
        {data.rows.map((r) => (
          <li key={r.id}>
            <Link href={crmHref(ws, r.id)} className="flex items-start gap-3 px-4 py-3.5 hover:bg-surface-2/60">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="font-medium text-text-strong">{r.name}</div>
                <div className="text-xs text-muted">{[CRM_CATEGORY_LABELS[r.category], r.owner?.name ?? 'بدون مسئول'].join(' · ')}</div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><CrmStatusBadge status={r.status} /><FollowUp r={r} /></div>
              </div>
              <ChevronLeft className="mt-1 size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <nav aria-label="صفحه‌بندی" className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted">
        <span>{formatNumber(from)} تا {formatNumber(to)} از {formatNumber(data.total)}</span>
        <div className="flex gap-2">{pageLink(data.page > 1 ? pageHref(data.page - 1) : null, 'قبلی')}{pageLink(data.page < pages ? pageHref(data.page + 1) : null, 'بعدی')}</div>
      </nav>
    </>
  );
}

const LEAD = 'روابط سازمانی رادار با شرکت‌های بالقوه، سازمان‌ها و نهادها، شرکای بالقوه، حامیان و مخاطبان تجاری؛ مدیران و کوچ‌ها با یک سطح دسترسی.';

export async function CrmListPage({ ws, search }: { ws: CrmWorkspace; search: CrmSearch }) {
  await gate(ws);
  const query = cleanSearch(search);
  const data = await getCrmList(ws, query).catch(() => null);
  const base = crmBase(ws);
  const quick = (p: Record<string, string>) => `${base}?${new URLSearchParams(p)}`;
  const only = (k: string, v: string) => query.get(k) === v && [...query.keys()].filter((x) => x !== 'page').length === 1;
  return (
    <div className="space-y-6">
      <Header title="CRM داخلی" lead={LEAD} actions={data?.canEdit ? <Link href={crmNewHref(ws)} className={buttonVariants({ variant: data.rows.length ? 'accent' : 'primary' })}><Plus aria-hidden /> رابطه‌ی تازه</Link> : null} />
      <CompaniesTabs ws={ws} active="crm" />
      {!data ? <Failed what="فهرست روابط" /> : (
        <>
          {!data.canEdit ? <Alert tone="info" title="فقط مشاهده">برای ثبت رابطه و پیگیری، مجوز «مدیریت» شرکت‌ها و CRM لازم است.</Alert> : null}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="همه‌ی روابط" value={data.counts.all} href={base} active={!query.size} />
            <Tile label="مسئولیت من" value={data.counts.mine} href={quick({ owner: 'me' })} active={only('owner', 'me')} />
            <Tile label="پیگیری عقب‌افتاده" value={data.counts.overdue} href={quick({ due: 'overdue' })} active={only('due', 'overdue')} tone="danger" />
            <Tile label="پیگیری ۷ روز آینده" value={data.counts.week} href={quick({ due: 'week' })} active={only('due', 'week')} />
          </div>
          <Card className="min-w-0 overflow-hidden p-0">
            <form role="search" aria-label="جست‌وجوی روابط" className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-[1fr_170px_170px_190px_auto]">
              <label className="sr-only" htmlFor="crm-q">نام، شهر یا مخاطب</label>
              <Input id="crm-q" name="q" defaultValue={query.get('q') ?? ''} placeholder="جست‌وجوی نام، شهر یا مخاطب" />
              <label className="sr-only" htmlFor="crm-cat">دسته</label>
              <Select id="crm-cat" name="category" defaultValue={query.get('category') ?? ''}>
                <option value="">همه‌ی دسته‌ها</option>
                {CRM_CATEGORIES.map((c) => <option key={c} value={c}>{CRM_CATEGORY_LABELS[c]}</option>)}
              </Select>
              <label className="sr-only" htmlFor="crm-status">وضعیت</label>
              <Select id="crm-status" name="status" defaultValue={query.get('status') ?? ''}>
                <option value="">همه‌ی وضعیت‌ها</option>
                {CRM_STATUSES.map((s) => <option key={s} value={s}>{`${CRM_STATUS_LABELS[s]} (${formatNumber(data.counts.byStatus[s])})`}</option>)}
              </Select>
              <label className="sr-only" htmlFor="crm-owner">مسئول</label>
              <Select id="crm-owner" name="owner" defaultValue={query.get('owner') ?? ''}>
                <option value="">همه‌ی مسئولان</option>
                <option value="me">مسئولیت من</option>
                <option value="none">بدون مسئول</option>
                {data.owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </Select>
              {query.get('due') ? <input type="hidden" name="due" value={query.get('due')!} /> : null}
              <div className="flex gap-2">
                <button type="submit" className={buttonVariants()}><Search aria-hidden /> جست‌وجو</button>
                {query.size ? <Link href={base} className={buttonVariants({ variant: 'ghost' })}>پاک کردن</Link> : null}
              </div>
            </form>
            <div className="border-t border-border"><List ws={ws} data={data} query={query} /></div>
          </Card>
        </>
      )}
    </div>
  );
}

// ─── New ──────────────────────────────────────────────────────────────────────

export async function CrmNewPage({ ws }: { ws: CrmWorkspace }) {
  await gate(ws);
  const data = await getCrmList(ws, new URLSearchParams({ page: '1' })).catch(() => null);
  if (data && !data.canEdit) notFound();
  return (
    <div className="space-y-6">
      <BackLink href={crmBase(ws)}>CRM داخلی</BackLink>
      <Header title="رابطه‌ی تازه" lead="بعد از ثبت، مخاطبان، اسناد و تاریخچه‌ی ارتباط را در صفحه‌ی همین رابطه اضافه کنید." />
      {data ? <NewRecordForm ws={ws} owners={data.owners} /> : <Failed what="فرم" />}
    </div>
  );
}

// ─── Record ───────────────────────────────────────────────────────────────────

const ENTRY_ICON: Record<CrmEntryKind, ReactNode> = {
  note: <StickyNote aria-hidden />,
  call: <PhoneCall aria-hidden />,
  meeting: <Users aria-hidden />,
  email: <Mail aria-hidden />,
  document: <FileText aria-hidden />,
  change: <Pencil aria-hidden />,
};

function Entry({ ws, recordId, e }: { ws: CrmWorkspace; recordId: string; e: CrmEntryView }) {
  const system = e.kind === 'change';
  return (
    <li className="relative flex gap-3 pb-6 last:pb-0">
      <span className={cn('relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full border [&_svg]:size-4', system ? 'border-border bg-surface text-muted' : 'border-primary/40 bg-primary-soft text-link')}>{ENTRY_ICON[e.kind]}</span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={cn('font-medium', system ? 'text-[14px] text-text' : 'text-text-strong')}>{e.subject}</span>
          {!system ? <Badge tone="neutral">{CRM_ENTRY_LABELS[e.kind]}</Badge> : null}
        </div>
        <div className="mt-0.5 text-[13px] text-muted">{system ? `${formatJalaliDateTime(new Date(e.createdAt))} · ${e.actor}` : `${ymdDay(e.occurredOn)} · ${e.actor}`}</div>
        {e.body ? <p className="mt-2 whitespace-pre-line text-sm leading-7">{e.body}</p> : null}
        {e.file ? (
          <a href={crmFileHref(ws, recordId, e.file.id)} className="mt-2 flex min-h-11 max-w-full items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-medium text-link hover:bg-surface-2 sm:inline-flex">
            <FileText className="size-4 shrink-0" aria-hidden /><span dir="auto" className="min-w-0 truncate">{e.file.name}</span><span className="shrink-0 text-muted">{`(${formatNumber(Math.max(1, Math.round(e.file.size / 1024)))} کیلوبایت)`}</span>
          </a>
        ) : null}
      </div>
    </li>
  );
}

function InfoCard({ r }: { r: CrmRecordView }) {
  const rows: { icon: ReactNode; label: string; value: ReactNode }[] = [
    ...(r.phone ? [{ icon: <Phone aria-hidden />, label: 'تلفن', value: <a href={`tel:${r.phone.replace(/[^\d+]/g, '')}`} dir="ltr" className="text-link hover:underline">{r.phone}</a> }] : []),
    ...(r.email ? [{ icon: <Mail aria-hidden />, label: 'ایمیل', value: <a href={`mailto:${r.email}`} dir="ltr" className="break-all text-link hover:underline">{r.email}</a> }] : []),
    ...(r.website ? [{ icon: <Globe aria-hidden />, label: 'وب‌سایت', value: <a href={r.website} target="_blank" rel="noopener noreferrer" dir="ltr" className="break-all text-link hover:underline">{r.website.replace(/^https?:\/\//, '')}</a> }] : []),
    ...(r.city || r.address ? [{ icon: <MapPin aria-hidden />, label: 'نشانی', value: [r.city, r.address].filter(Boolean).join('، ') }] : []),
  ];
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">اطلاعات</h2>
      {r.summary ? <p className="mt-2 whitespace-pre-line text-sm leading-7">{r.summary}</p> : null}
      {rows.length ? (
        <dl className={cn('space-y-3 text-sm', r.summary ? 'mt-3 border-t border-border pt-3' : 'mt-3')}>
          {rows.map((x) => (
            <div key={x.label} className="flex items-start gap-3">
              <span className="mt-0.5 text-muted [&_svg]:size-4">{x.icon}</span>
              <div className="min-w-0"><dt className="text-[13px] text-muted">{x.label}</dt><dd className="font-medium">{x.value}</dd></div>
            </div>
          ))}
        </dl>
      ) : !r.summary ? <p className="mt-2 text-sm text-muted">راه تماس یا توضیحی ثبت نشده است.</p> : null}
      <p className="mt-4 border-t border-border pt-3 text-[13px] text-muted">{`ثبت ${formatJalaliDate(new Date(r.createdAt), { dateStyle: 'medium' })} توسط ${r.createdBy}`}</p>
    </Card>
  );
}

export async function CrmRecordPage({ ws, id }: { ws: CrmWorkspace; id: string }) {
  await gate(ws);
  if (!UUID.test(id)) notFound();
  let r: CrmRecordView | null | 'failed';
  try {
    r = await getCrmRecord(ws, id);
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    r = 'failed';
  }
  if (r === null) notFound();
  if (r === 'failed') return <div className="space-y-6"><BackLink href={crmBase(ws)}>CRM داخلی</BackLink><Failed what="رابطه" /></div>;
  const history = r.entries;
  return (
    <div className="space-y-6">
      <BackLink href={crmBase(ws)}>CRM داخلی</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><Badge tone="neutral">{CRM_CATEGORY_LABELS[r.category]}</Badge><CrmStatusBadge status={r.status} /></div>
          <h1 className="mt-2 text-2xl font-bold md:text-[28px]">{r.name}</h1>
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex gap-1.5"><dt className="text-muted">مسئول:</dt><dd className="font-medium">{r.owner?.name ?? 'بدون مسئول'}</dd></div>
            <div className="flex gap-1.5"><dt className="text-muted">پیگیری بعدی:</dt><dd><FollowUp r={r} /></dd></div>
          </dl>
        </div>
        {r.canEdit ? <EditRecord ws={ws} record={r} /> : null}
      </div>
      {r.overdue ? <Alert tone="warning" title="تاریخ پیگیری این رابطه گذشته است">بعد از تماس یا جلسه، آن را در تاریخچه ثبت کنید و تاریخ پیگیری بعدی را تعیین کنید.</Alert> : null}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          {r.canEdit ? <LogEntryForm ws={ws} record={r} /> : null}
          <Card className="p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><MessageSquareText className="size-5 text-muted" aria-hidden /> تاریخچه‌ی رابطه</h2>
            <p className="mt-1 text-sm text-muted">یادداشت‌ها، تماس‌ها، جلسه‌ها، اسناد و تغییرها؛ هیچ ثبتی ویرایش یا حذف نمی‌شود.</p>
            {history.length ? (
              <ol className="relative mt-5 before:absolute before:inset-y-2 before:start-[17px] before:w-px before:bg-border">
                {history.map((e) => <Entry key={e.id} ws={ws} recordId={r.id} e={e} />)}
              </ol>
            ) : <p className="mt-4 text-sm text-muted">هنوز چیزی ثبت نشده است.</p>}
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <InfoCard r={r} />
          <ContactsCard ws={ws} record={r} />
          {r.canEdit ? <DocumentUpload ws={ws} recordId={r.id} /> : null}
        </div>
      </div>
    </div>
  );
}
