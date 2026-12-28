import { PARTNER_REQUEST_KIND_LABELS, PARTNER_REQUEST_STATUS_LABELS, PARTNER_REQUEST_STATUSES, type PartnerRequestStatus } from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card, cn, Input, Select, StatePanel } from '@radar/ui';
import { ExternalLink, Gift, Globe2, Mail, Phone, Plus, Search, SearchX, Store, UserRound } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { BackLink } from '@/components/admin/users/bits';
import { CommunicationTabs } from '@/components/mentorship/tabs';
import { GatePage } from '@/components/workspace/gate-page';
import { companyNextStep, requireModule } from '@/components/workspace/workspace-route';
import { toPersianDigits } from '@/lib/format';
import { getAdminPartner, getAdminPartnerRequests, getAdminPartners, getCompanyPartner, getCompanyPartners, getPartnerRequest } from '@/lib/server-api';
import { AdminCompaniesTabs, day, Failed, History, PartnerCardView, PartnerLogo, PartnerStatusBadge, RequestRows, RequestStatusBadge } from './bits';
import { CategoryManager, LogoCard, PartnerForm, PartnerRequestForm, RequestUpdateForm } from './forms';
import { ADMIN_PARTNER_REQUESTS, ADMIN_PARTNERS, adminPartnerHref, adminPartnerRequestHref, COMPANY_PARTNERS, companyPartnerHref, companyPartnerRequestHref } from './paths';

/** Server pages of the partner directory (6.4b, P-50): company and admin. */

const UUID = /^[0-9a-f-]{36}$/i;
const n = (v: number) => toPersianDigits(String(v));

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

async function load<T>(p: Promise<T | null>): Promise<T | null | 'failed'> {
  try {
    return await p;
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e;
    return 'failed';
  }
}

// ─── Company ──────────────────────────────────────────────────────────────────

async function companyGate() {
  const { me, item } = await requireModule('company', 'company.communication', ['active', 'limited', 'locked']);
  return { me, item, gate: item.state === 'locked' ? <GatePage item={item} next={await companyNextStep()} /> : null };
}

export type PartnerSearch = { q?: string; category?: string; country?: string };

export async function CompanyPartners({ search }: { search: PartnerSearch }) {
  const { item, gate } = await companyGate();
  if (gate) return gate;
  const q = { q: search.q?.trim().slice(0, 80) || undefined, category: search.category && UUID.test(search.category) ? search.category : undefined, country: search.country?.slice(0, 60) || undefined };
  const view = await getCompanyPartners(q).catch(() => null);
  const filtered = !!(q.q || q.category || q.country);
  return (
    <div className="space-y-6">
      <Header title="ارتباطات و منتورینگ" lead="سازمان‌ها و ارائه‌دهندگان خدماتی که شبکه‌ی شتاب‌دهنده تأییدشان کرده است: بانک، حمل‌ونقل، گمرک، بیمه، حقوقی، بازرسی و بیشتر. شرکا منتور نیستند؛ خدمت می‌دهند." />
      <CommunicationTabs active="partners" mentors={item.state === 'active'} />
      {!view ? <Failed what="فهرست شرکا" /> : (
        <>
          {!view.canBrowse ? <Alert tone="info" title="فهرست شرکا برای شرکت‌های در حال اجرای برنامه است">درخواست‌های قبلی شما پایین همین صفحه دیده می‌شوند.</Alert> : (
            <>
              <Card className="p-4">
                <form role="search" aria-label="جست‌وجوی شرکا" className="grid gap-3 md:grid-cols-[1fr_220px_200px_auto]">
                  <label className="sr-only" htmlFor="pq">نام یا خدمت</label>
                  <Input id="pq" name="q" defaultValue={q.q} placeholder="جست‌وجوی نام یا خدمت" />
                  <label className="sr-only" htmlFor="pcat">دسته‌ی خدمت</label>
                  <Select id="pcat" name="category" defaultValue={q.category ?? ''}>
                    <option value="">همه‌ی دسته‌ها</option>
                    {view.categories.map((c) => <option key={c.id} value={c.id}>{`${c.name} (${n(c.partners)})`}</option>)}
                  </Select>
                  <label className="sr-only" htmlFor="pcountry">کشور یا منطقه</label>
                  <Select id="pcountry" name="country" defaultValue={q.country ?? ''}>
                    <option value="">همه‌ی کشورها</option>
                    {view.countries.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                  <div className="flex gap-2">
                    <button type="submit" className={buttonVariants()}><Search aria-hidden /> جست‌وجو</button>
                    {filtered ? <Link href={COMPANY_PARTNERS} className={buttonVariants({ variant: 'ghost' })}>پاک کردن</Link> : null}
                  </div>
                </form>
              </Card>
              {view.partners.length ? (
                <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {view.partners.map((p) => <li key={p.id}><PartnerCardView p={p} scope="company" href={companyPartnerHref(p.id)} footer={<Link href={companyPartnerHref(p.id)} className="inline-block pt-1 font-medium text-link hover:underline">مشاهده و درخواست معرفی</Link>} /></li>)}
                </ul>
              ) : (
                <Card>
                  {filtered ? (
                    <StatePanel icon={<SearchX aria-hidden />} title="شریکی با این جست‌وجو پیدا نشد" description="واژه‌ی دیگری بنویسید یا فیلتر دسته و کشور را بردارید." action={<Link href={COMPANY_PARTNERS} className={buttonVariants({ variant: 'secondary' })}>همه‌ی شرکا</Link>} />
                  ) : (
                    <StatePanel icon={<Store aria-hidden />} title="هنوز شریکی برای برنامه‌ی شما منتشر نشده" description="وقتی تیم شتاب‌دهنده شرکا را معرفی کند، این‌جا دیده می‌شوند." />
                  )}
                </Card>
              )}
            </>
          )}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">درخواست‌های شما</h2>
            <RequestRows rows={view.requests} href={companyPartnerRequestHref} empty={{ title: 'هنوز درخواستی نفرستاده‌اید', text: 'از صفحه‌ی هر شریک می‌توانید معرفی یا هماهنگی تماس بخواهید.' }} />
          </section>
        </>
      )}
    </div>
  );
}

function ContactCard({ p }: { p: { contactPerson: string; phone: string; email: string; website: string; channels: string; countries: string[] } }) {
  const rows: { icon: ReactNode; label: string; value: ReactNode }[] = [
    ...(p.contactPerson ? [{ icon: <UserRound aria-hidden />, label: 'رابط', value: p.contactPerson }] : []),
    ...(p.phone ? [{ icon: <Phone aria-hidden />, label: 'تلفن', value: <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} dir="ltr" className="text-link hover:underline">{p.phone}</a> }] : []),
    ...(p.email ? [{ icon: <Mail aria-hidden />, label: 'ایمیل', value: <a href={`mailto:${p.email}`} dir="ltr" className="break-all text-link hover:underline">{p.email}</a> }] : []),
    ...(p.website ? [{ icon: <ExternalLink aria-hidden />, label: 'وب‌سایت', value: <a href={p.website} target="_blank" rel="noopener noreferrer" dir="ltr" className="break-all text-link hover:underline">{p.website.replace(/^https?:\/\//, '')}</a> }] : []),
  ];
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">راه‌های تماس</h2>
      {rows.length ? (
        <dl className="mt-3 space-y-3 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-3">
              <span className="mt-0.5 text-muted [&_svg]:size-4">{r.icon}</span>
              <div className="min-w-0"><dt className="text-[13px] text-muted">{r.label}</dt><dd className="font-medium">{r.value}</dd></div>
            </div>
          ))}
        </dl>
      ) : <p className="mt-2 text-sm text-muted">راه تماسی ثبت نشده است؛ از تیم شتاب‌دهنده معرفی بخواهید.</p>}
      {p.channels ? <p className="mt-3 whitespace-pre-line border-t border-border pt-3 text-sm leading-7">{p.channels}</p> : null}
      {p.countries.length ? (
        <div className="mt-3 border-t border-border pt-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold"><Globe2 className="size-4 text-muted" aria-hidden /> کشورها و مناطق</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">{p.countries.map((c) => <Badge key={c} tone="neutral">{c}</Badge>)}</div>
        </div>
      ) : null}
    </Card>
  );
}

export async function CompanyPartner({ id }: { id: string }) {
  const { item, gate } = await companyGate();
  if (gate) return gate;
  if (item.state !== 'active' || !UUID.test(id)) notFound();
  const p = await load(getCompanyPartner(id));
  if (p === null) notFound();
  if (p === 'failed') return <div className="space-y-6"><BackLink href={COMPANY_PARTNERS}>شرکا و خدمات</BackLink><Failed what="شریک" /></div>;
  const open = p.requests.find((r) => r.status === 'submitted' || r.status === 'in_progress');
  return (
    <div className="space-y-6">
      <BackLink href={COMPANY_PARTNERS}>شرکا و خدمات</BackLink>
      <div className="flex items-start gap-4">
        <PartnerLogo p={p} scope="company" size={72} />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold md:text-[28px]">{p.name}</h1>
          <p className="mt-1 max-w-3xl text-muted">{p.summary}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{p.categories.map((c) => <Badge key={c.id} tone="primary">{c.name}</Badge>)}</div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 md:p-6">
            <h2 className="text-lg font-semibold">خدمات</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7">{p.services}</p>
          </Card>
          {p.benefitsText ? (
            <Card className="border-accent/40 bg-accent-soft p-5 md:p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Gift className="size-5" aria-hidden /> شرایط ویژه برای شرکت‌های رادار</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-7">{p.benefitsText}</p>
            </Card>
          ) : null}
          {open ? (
            <Alert tone="info" title="برای این شریک یک درخواست باز دارید">
              <Link href={companyPartnerRequestHref(open.id)} className="text-sm font-medium text-link hover:underline">پیگیری درخواست</Link>
            </Alert>
          ) : <PartnerRequestForm partnerId={p.id} partnerName={p.name} />}
          {p.requests.length ? (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">درخواست‌های شما به این شریک</h2>
              <RequestRows rows={p.requests} href={companyPartnerRequestHref} empty={{ title: '', text: '' }} />
            </section>
          ) : null}
        </div>
        <div className="min-w-0 space-y-6"><ContactCard p={p} /></div>
      </div>
    </div>
  );
}

function RequestHead({ r }: { r: { partner: { name: string }; status: PartnerRequestStatus; kind: keyof typeof PARTNER_REQUEST_KIND_LABELS; createdAt: string; requestedBy: string; company?: { name: string } } }) {
  return (
    <div className="min-w-0">
      <RequestStatusBadge status={r.status} />
      <h1 className="mt-2 text-2xl font-bold md:text-[28px]">{`درخواست ${r.kind === 'introduction' ? 'معرفی به' : 'هماهنگی تماس با'} ${r.partner.name}`}</h1>
      <p className="mt-1 text-muted">{[r.company?.name, `ثبت ${day(r.createdAt)} توسط ${r.requestedBy}`].filter(Boolean).join('، ')}</p>
    </div>
  );
}

export async function CompanyPartnerRequest({ id }: { id: string }) {
  const { gate } = await companyGate();
  if (gate) return gate;
  if (!UUID.test(id)) notFound();
  const r = await load(getPartnerRequest('/workspace/company/partners', id));
  if (r === null) notFound();
  return (
    <div className="space-y-6">
      <BackLink href={COMPANY_PARTNERS}>شرکا و خدمات</BackLink>
      {r === 'failed' ? <Failed what="درخواست" /> : (
        <>
          <RequestHead r={r} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
            <Card className="h-fit p-5 md:p-6">
              <h2 className="text-lg font-semibold">پیگیری</h2>
              <div className="mt-4"><History items={r.history} /></div>
            </Card>
            <Card className="h-fit p-5">
              <h2 className="text-lg font-semibold">شرح نیاز</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-7">{r.need}</p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function AdminPartners() {
  await requireModule('admin', 'admin.companies');
  const view = await getAdminPartners().catch(() => null);
  return (
    <div className="space-y-6">
      <Header
        title="شرکا و ارائه‌دهندگان خدمات"
        lead="فهرست شرکا و ارائه‌دهندگان خدمات برای شرکت‌های پذیرفته‌شده. فقط شریک منتشرشده و فقط به شرکت‌های برنامه‌های انتخاب‌شده نشان داده می‌شود."
        actions={view?.canManage ? <Link href={`${ADMIN_PARTNERS}/new`} className={buttonVariants({ variant: view.partners.length ? 'accent' : 'primary' })}><Plus aria-hidden /> شریک تازه</Link> : null}
      />
      <AdminCompaniesTabs active="partners" open={view?.openRequests} />
      {!view ? <Failed what="شرکا" /> : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
          <div className="min-w-0">
            {view.partners.length ? (
              <Card className="min-w-0 overflow-hidden p-0">
                <ul className="divide-y divide-border">
                  {view.partners.map((p) => (
                    <li key={p.id}>
                      <Link href={adminPartnerHref(p.id)} className="flex items-start gap-3 px-5 py-4 hover:bg-surface-2/60">
                        <PartnerLogo p={p} scope="admin" size={48} />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2"><span className="font-medium text-text-strong">{p.name}</span><PartnerStatusBadge status={p.status} />{p.openRequests ? <Badge tone="warning">{`${n(p.openRequests)} درخواست باز`}</Badge> : null}</span>
                          <span className="mt-1 block text-[13px] text-muted">{[p.categories.map((c) => c.name).join('، ') || 'بدون دسته', p.programs.length ? p.programs.map((x) => x.name).join('، ') : 'همه‌ی برنامه‌ها', `آخرین تغییر ${day(p.updatedAt)}`].join(' | ')}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <Card><StatePanel icon={<Store aria-hidden />} title="هنوز شریکی ثبت نشده" description="شریک را با معرفی، خدمات، کشورها و راه تماس ثبت کنید و منتشر کنید." action={view.canManage ? <Link href={`${ADMIN_PARTNERS}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> شریک تازه</Link> : undefined} /></Card>
            )}
          </div>
          <div className="min-w-0"><CategoryManager initial={view.categories} canManage={view.canManage} /></div>
        </div>
      )}
    </div>
  );
}

export async function AdminPartnerEdit({ id }: { id?: string }) {
  await requireModule('admin', 'admin.companies');
  const [list, partner] = await Promise.all([getAdminPartners().catch(() => null), id ? (UUID.test(id) ? load(getAdminPartner(id)) : Promise.resolve(null)) : Promise.resolve(undefined)]);
  if (partner === null) notFound();
  if (list && !list.canManage && !id) notFound();
  const failed = !list || partner === 'failed';
  return (
    <div className="space-y-6">
      <BackLink href={ADMIN_PARTNERS}>شرکا و ارائه‌دهندگان خدمات</BackLink>
      {failed ? <Failed what="شریک" /> : (
        <>
          <div className="flex items-start gap-4">
            {partner ? <PartnerLogo p={partner} scope="admin" size={64} /> : null}
            <div className="min-w-0">
              {partner ? <PartnerStatusBadge status={partner.status} /> : null}
              <h1 className="mt-1 text-2xl font-bold md:text-[28px]">{partner ? partner.name : 'شریک تازه'}</h1>
              <p className="mt-1 text-muted">{partner ? `ثبت ${day(partner.createdAt)}، آخرین تغییر ${day(partner.updatedAt)}` : 'پیش‌نویس فقط برای مدیران دیده می‌شود؛ با انتشار به فهرست شرکت‌ها می‌رود.'}</p>
            </div>
          </div>
          {partner && !partner.canManage ? <Alert tone="info" title="فقط مشاهده">ویرایش شرکا مجوز «مدیریت شرکت‌ها» می‌خواهد.</Alert> : null}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
            <div className="min-w-0"><PartnerForm initial={partner ?? null} categories={list.categories} programs={list.programs} /></div>
            {partner ? (
              <div className="min-w-0 space-y-6">
                {partner.canManage ? <LogoCard partner={partner} /> : null}
                <Card className="p-5">
                  <h2 className="text-lg font-semibold">درخواست‌ها</h2>
                  <p className="mt-1 text-sm text-muted">درخواست‌های معرفی و تماس شرکت‌ها به این شریک.</p>
                  <Link href={`${ADMIN_PARTNER_REQUESTS}?partner=${partner.id}`} className="mt-3 inline-block text-sm font-medium text-link hover:underline">مشاهده‌ی درخواست‌ها</Link>
                </Card>
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

export async function AdminPartnerRequests({ status, partner }: { status?: string; partner?: string }) {
  await requireModule('admin', 'admin.companies');
  const s = status === 'all' ? undefined : (PARTNER_REQUEST_STATUSES as readonly string[]).includes(status ?? '') ? status : 'open';
  const [rows, all] = await Promise.all([getAdminPartnerRequests(s).catch(() => null), getAdminPartners().catch(() => null)]);
  const shown = rows && partner && UUID.test(partner) ? rows.filter((r) => r.partner.id === partner) : rows;
  const opts = [{ key: 'open', label: 'باز' }, ...PARTNER_REQUEST_STATUSES.map((x) => ({ key: x, label: PARTNER_REQUEST_STATUS_LABELS[x] })), { key: 'all', label: 'همه' }];
  const current = status === 'all' ? 'all' : (s ?? 'open');
  return (
    <div className="space-y-6">
      <Header title="درخواست‌های معرفی" lead="درخواست‌های معرفی و هماهنگی تماس شرکت‌ها با شرکا. پیام هر پیگیری را شرکت می‌بیند؛ یادداشت داخلی فقط برای تیم است." />
      <AdminCompaniesTabs active="requests" open={all?.openRequests} />
      <div role="group" aria-label="وضعیت" className="flex flex-wrap gap-2">
        {opts.map((o) => (
          <Link key={o.key} href={`${ADMIN_PARTNER_REQUESTS}?status=${o.key}${partner ? `&partner=${partner}` : ''}`} aria-current={current === o.key ? 'true' : undefined} className={cn('inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors', current === o.key ? 'border-primary bg-primary/15 font-medium text-text-strong' : 'border-border text-muted hover:bg-surface-2')}>
            {o.label}
          </Link>
        ))}
      </div>
      {shown ? <RequestRows rows={shown} href={adminPartnerRequestHref} showCompany empty={{ title: current === 'open' ? 'درخواست بازی نیست' : 'درخواستی با این وضعیت نیست', text: 'درخواست‌های تازه‌ی شرکت‌ها این‌جا دیده می‌شوند.' }} /> : <Failed what="درخواست‌ها" />}
    </div>
  );
}

export async function AdminPartnerRequest({ id }: { id: string }) {
  await requireModule('admin', 'admin.companies');
  if (!UUID.test(id)) notFound();
  const r = await load(getPartnerRequest('/admin/partners', id));
  if (r === null) notFound();
  return (
    <div className="space-y-6">
      <BackLink href={ADMIN_PARTNER_REQUESTS}>درخواست‌های معرفی</BackLink>
      {r === 'failed' ? <Failed what="درخواست" /> : (
        <>
          <RequestHead r={r} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
            <div className="min-w-0 space-y-6">
              <Card className="p-5 md:p-6">
                <h2 className="text-lg font-semibold">شرح نیاز</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-7">{r.need}</p>
                <p className="mt-3 text-[13px] text-muted">{`${PARTNER_REQUEST_KIND_LABELS[r.kind]}، ${r.program.name}`}</p>
              </Card>
              <Card className="p-5 md:p-6">
                <h2 className="text-lg font-semibold">پیگیری</h2>
                <div className="mt-4"><History items={r.history} /></div>
              </Card>
            </div>
            <div className="min-w-0 space-y-6">
              {r.canUpdate && (r.status === 'submitted' || r.status === 'in_progress') ? <RequestUpdateForm r={r} /> : null}
              <Card className="p-5">
                <h2 className="text-lg font-semibold">پرونده‌ها</h2>
                <ul className="mt-2 space-y-2 text-sm">
                  <li><Link href={`/admin/companies/${r.company.id}`} className="font-medium text-link hover:underline">{`شرکت: ${r.company.name}`}</Link></li>
                  <li><Link href={adminPartnerHref(r.partner.id)} className="font-medium text-link hover:underline">{`شریک: ${r.partner.name}`}</Link></li>
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
