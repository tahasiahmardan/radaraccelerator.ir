import { DISCOUNT_AUDIENCE_LABELS, GATEWAY_PROVIDER_LABELS, discountValueLabel, type DiscountCodeRow } from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card, StatePanel, StatTile } from '@radar/ui';
import { BadgePercent, BookOpen, ChevronLeft, CreditCard, FileText, Landmark, Plus, ReceiptText, RotateCcw, TicketPercent, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackLink } from '@/components/admin/users/bits';
import { ADMIN_COURSES } from '@/components/learning/paths';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatJalaliDateTime, toPersianDigits } from '@/lib/format';
import { getFinanceDiscount, getFinanceDiscounts, getFinanceOverview, getFinancePricing, getFinanceSettings } from '@/lib/server-api';
import { day, DiscountBadge, Failed, FinanceHeader, OfferingBadge, price, ymdLabel } from './bits';
import { ChargesEditor, DiscountForm, GatewayEditor, PriceEditor } from './forms';
import { discountHref, FINANCE_DISCOUNTS, FINANCE_ORDERS, FINANCE_PAYMENTS, FINANCE_PRICING, FINANCE_REPORTS, FINANCE_SETTINGS } from './paths';

/** Server pages of Admin › Finance & Payments (7.1a, P-56). */

const UUID = /^[0-9a-f-]{36}$/i;
const n = (v: number) => toPersianDigits(String(v));

const SECTIONS: { title: string; description: string; icon: LucideIcon; href?: string; at?: string }[] = [
  { title: 'قیمت دوره‌ها', description: 'قیمت هر دوره و این‌که فروخته می‌شود یا نه؛ هر تغییر با تاریخچه.', icon: BookOpen, href: FINANCE_PRICING },
  { title: 'کدهای تخفیف', description: 'کد درصدی یا مبلغ ثابت، عمومی یا برای گروه، شرکت و دوره‌ی مشخص.', icon: TicketPercent, href: FINANCE_DISCOUNTS },
  { title: 'مالیات و درگاه پرداخت', description: 'مالیات و هزینه‌های اضافی، و درگاه پرداخت آنلاین.', icon: Landmark, href: FINANCE_SETTINGS },
  { title: 'سفارش‌ها و فاکتورها', description: 'همه‌ی سفارش‌های شرکت‌ها با جست‌وجو، وضعیت، پرداخت‌ها و استرداد هر سفارش.', icon: ReceiptText, href: FINANCE_ORDERS },
  { title: 'تراکنش‌ها و استرداد', description: 'همه‌ی تلاش‌های پرداخت، نتیجه‌های نامعلوم، پرداخت‌های تکراری و استردادها.', icon: RotateCcw, href: FINANCE_PAYMENTS },
  { title: 'گزارش‌های مالی', description: 'درآمد، تخفیف‌ها، مالیات و استردادها در هر بازه، با فیلتر دوره و خروجی CSV.', icon: FileText, href: FINANCE_REPORTS },
];

export async function FinanceOverviewPage() {
  await requireModule('admin', 'admin.finance');
  const o = await getFinanceOverview().catch(() => null);
  return (
    <div className="space-y-6">
      <FinanceHeader title="مالی و پرداخت‌ها" lead="قیمت‌گذاری، تخفیف، مالیات و درگاه پرداخت؛ یک هسته‌ی مالی برای همه‌ی بخش‌های رادار. مبلغ‌ها به ریال ذخیره و به تومان نمایش داده می‌شوند." current="overview" />
      {!o ? <Failed what="خلاصه‌ی مالی" /> : (
        <>
          {o.gateway.enabled && o.gateway.provider === 'test' ? (
            <Alert tone="warning" title="درگاه آزمایشی فعال است">پرداخت‌ها پول واقعی جابه‌جا نمی‌کنند. پس از انتخاب درگاه پرداخت، آن را جایگزین کنید.</Alert>
          ) : null}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile label="دوره‌های در حال فروش" value={n(o.coursesOnSale)} hint={`${n(o.coursesPriced)} دوره قیمت دارد`} marker={<BookOpen className="size-4" aria-hidden />} />
            <StatTile label="کدهای تخفیف فعال" value={n(o.activeCodes)} hint="قابل استفاده از امروز" marker={<BadgePercent className="size-4" aria-hidden />} />
            <StatTile label="مالیات و هزینه‌ها" value={n(o.chargesEnabled)} hint={o.chargesEnabled ? 'ردیف فعال' : 'چیزی اضافه نمی‌شود'} marker={<Landmark className="size-4" aria-hidden />} />
            <StatTile label="پرداخت آنلاین" value={<span className="text-[22px]">{o.gateway.enabled ? 'فعال' : 'غیرفعال'}</span>} hint={GATEWAY_PROVIDER_LABELS[o.gateway.provider]} marker={<CreditCard className="size-4" aria-hidden />} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {SECTIONS.map((s) => {
              const body = (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <span className={s.href ? 'grid size-11 place-items-center rounded-[12px] bg-primary-soft text-link' : 'grid size-11 place-items-center rounded-[12px] bg-surface-2 text-muted'}>
                      <s.icon className="size-[22px]" aria-hidden />
                    </span>
                    {s.href ? <ChevronLeft className="mt-3 size-4 text-muted transition-transform group-hover:-translate-x-0.5" aria-hidden /> : <Badge tone="neutral" className="whitespace-nowrap">نقطه‌ی بازبینی {s.at}</Badge>}
                  </div>
                  <h2 className="mt-4 font-semibold text-text-strong">{s.title}</h2>
                  <p className="mt-1 text-[14px] leading-7 text-muted">{s.description}</p>
                </>
              );
              return s.href ? (
                <Link key={s.title} href={s.href} className="group block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <Card className="h-full p-5 transition-colors group-hover:border-border-strong">{body}</Card>
                </Link>
              ) : (
                <Card key={s.title} className="p-5 opacity-80" aria-disabled>{body}</Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export async function FinancePricingPage() {
  await requireModule('admin', 'admin.finance');
  const v = await getFinancePricing().catch(() => null);
  return (
    <div className="space-y-6">
      <FinanceHeader title="قیمت دوره‌ها" lead="هر دوره قیمت جداگانه دارد. فقط دوره‌ی منتشرشده با وضعیت «در حال فروش» قابل خرید است؛ تغییر قیمت سفارش‌های قبلی را تغییر نمی‌دهد." current="pricing" />
      {!v ? <Failed what="قیمت دوره‌ها" /> : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
          <div className="min-w-0">
            {!v.canManage ? <Alert tone="info" title="فقط مشاهده" className="mb-4">تغییر قیمت مجوز «مدیریت مالی» می‌خواهد.</Alert> : null}
            {v.courses.length ? (
              <Card className="overflow-hidden p-0">
                <ul className="divide-y divide-border">
                  {v.courses.map((c) => (
                    <li key={c.courseId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                      <div className="min-w-0 flex-1 basis-60">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-text-strong">{c.courseTitle}</span>
                          <OfferingBadge status={c.status} />
                          {c.courseStatus !== 'published' ? <Badge tone="neutral">{c.courseStatus === 'draft' ? 'دوره پیش‌نویس است' : 'دوره بایگانی است'}</Badge> : null}
                        </div>
                        <div className="mt-1 text-[13px] text-muted">{c.updatedAt ? `آخرین تغییر ${day(c.updatedAt)}${c.history[0] ? `، ${c.history[0].byName}` : ''}` : 'هنوز قیمت‌گذاری نشده'}</div>
                      </div>
                      <div className="text-[17px] font-semibold tabular text-text-strong">{price(c.priceIrr)}</div>
                      {v.canManage ? <PriceEditor row={c} /> : null}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <Card>
                <StatePanel icon={<BookOpen aria-hidden />} title="هنوز دوره‌ای ساخته نشده" description="دوره‌ها در مرکز آموزش ساخته می‌شوند؛ بعد این‌جا قیمت می‌گیرند." action={<Link href={ADMIN_COURSES} className={buttonVariants({ variant: 'secondary' })}>رفتن به مرکز آموزش</Link>} />
              </Card>
            )}
          </div>
          <Card className="h-fit p-5">
            <h2 className="text-lg font-semibold">هزینه‌ی برنامه‌ها</h2>
            <p className="mt-1 text-sm leading-7 text-muted">هزینه‌ی هر برنامه در تنظیمات همان برنامه (مرحله‌ی ظرفیت و هزینه) تعیین می‌شود. این‌که هزینه کِی و چطور دریافت شود هنوز باید تأیید شود.</p>
            {v.programs.length ? (
              <ul className="mt-3 divide-y divide-border text-sm">
                {v.programs.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <Link href={`/admin/programs/${p.id}`} className="min-w-0 truncate text-link hover:underline">{p.title}</Link>
                    <span className="shrink-0 tabular text-text">{p.priceIrr === null ? 'تعیین نشده' : p.priceIrr === 0 ? 'رایگان' : price(p.priceIrr)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-muted">برنامه‌ای ساخته نشده است.</p>}
          </Card>
        </div>
      )}
    </div>
  );
}

function audienceLine(c: DiscountCodeRow) {
  const who = c.company ? c.company.name : DISCOUNT_AUDIENCE_LABELS[c.audience];
  const what = c.offerings.length ? (c.offerings.length === 1 ? c.offerings[0]!.title : `${n(c.offerings.length)} دوره`) : 'همه‌ی دوره‌ها';
  const when = c.validTo ? `تا ${ymdLabel(c.validTo)}` : 'بدون تاریخ پایان';
  return [who, what, when].join(' | ');
}

export async function FinanceDiscountsPage() {
  await requireModule('admin', 'admin.finance');
  const v = await getFinanceDiscounts().catch(() => null);
  const action = v?.canManage ? <Link href={`${FINANCE_DISCOUNTS}/new`} className={buttonVariants({ variant: 'accent' })}><Plus aria-hidden /> کد تازه</Link> : null;
  return (
    <div className="space-y-6">
      <FinanceHeader title="کدهای تخفیف" lead="تخفیف همیشه در سرور حساب و بررسی می‌شود. کد حذف نمی‌شود؛ غیرفعال می‌شود تا سفارش‌های قبلی پیوندشان را داشته باشند." current="discounts" actions={action} />
      {!v ? <Failed what="کدهای تخفیف" /> : v.codes.length ? (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-border">
            {v.codes.map((c) => (
              <li key={c.id}>
                <Link href={discountHref(c.id)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-surface-2/60">
                  <span className="min-w-0 flex-1 basis-64">
                    <span className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-semibold tracking-wide text-text-strong">{c.code}</span>
                      <DiscountBadge state={c.state} />
                    </span>
                    <span className="mt-1 block text-[13px] text-muted">{audienceLine(c)}</span>
                  </span>
                  <span className="text-end">
                    <span className="block font-semibold tabular text-text-strong">{discountValueLabel(c)}</span>
                    <span className="block text-[13px] text-muted">{c.maxUses ? `${n(c.used)} از ${n(c.maxUses)} استفاده` : `${n(c.used)} استفاده`}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card>
          <StatePanel icon={<TicketPercent aria-hidden />} title="هنوز کد تخفیفی ساخته نشده" description="کد عمومی، کد برای گروهی مثل فارغ‌التحصیلان یا کد برای یک شرکت بسازید." action={action ?? undefined} />
        </Card>
      )}
    </div>
  );
}

export async function FinanceDiscountEditPage({ id, created }: { id?: string; created?: boolean }) {
  await requireModule('admin', 'admin.finance');
  const [list, code] = await Promise.all([
    getFinanceDiscounts().catch(() => null),
    id ? (UUID.test(id) ? getFinanceDiscount(id).catch(() => 'failed' as const) : Promise.resolve(null)) : Promise.resolve(undefined),
  ]);
  if (code === null) notFound();
  if (list && !list.canManage && !id) notFound();
  const failed = !list || code === 'failed';
  return (
    <div className="space-y-6">
      <BackLink href={FINANCE_DISCOUNTS}>کدهای تخفیف</BackLink>
      {failed ? <Failed what="کد تخفیف" /> : (
        <>
          <div>
            {code ? <DiscountBadge state={code.state} /> : null}
            <h1 className="mt-1 text-2xl font-bold md:text-[28px]">{code ? <span dir="ltr">{code.code}</span> : 'کد تخفیف تازه'}</h1>
            <p className="mt-1 text-muted">{code ? `ساخته‌شده ${day(code.createdAt)}، آخرین تغییر ${formatJalaliDateTime(new Date(code.updatedAt))}` : 'کد پس از ساخت فوراً قابل استفاده است، مگر این‌که تاریخ شروع بگذارید یا آن را غیرفعال کنید.'}</p>
          </div>
          {created ? <Alert tone="success" title="کد تخفیف ساخته شد" /> : null}
          {list && !list.canManage ? <Alert tone="info" title="فقط مشاهده">ساخت و تغییر کد تخفیف مجوز «مدیریت مالی» می‌خواهد.</Alert> : null}
          <Card className="p-5 md:p-6">
            <DiscountForm initial={code ?? null} options={{ courses: list.courses, companies: list.companies }} canManage={list.canManage} />
          </Card>
        </>
      )}
    </div>
  );
}

export async function FinanceSettingsPage() {
  await requireModule('admin', 'admin.finance');
  const v = await getFinanceSettings().catch(() => null);
  return (
    <div className="space-y-6">
      <FinanceHeader title="مالیات و درگاه پرداخت" lead="مالیات و هزینه‌های اضافی جداگانه در پیش‌فاکتور و فاکتور نشان داده می‌شوند. هر سفارش تنظیمات لحظه‌ی ثبت خود را نگه می‌دارد." current="settings" />
      {!v ? <Failed what="تنظیمات مالی" /> : (
        <>
          {!v.canConfigure ? <Alert tone="info" title="فقط مشاهده">تغییر مالیات و درگاه پرداخت مجوز حساس «تنظیم درگاه پرداخت و مالیات» می‌خواهد.</Alert> : null}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_400px]">
            <Card className="min-w-0 p-5 md:p-6">
              <h2 className="text-lg font-semibold">مالیات و هزینه‌های اضافی</h2>
              <p className="mb-4 mt-1 text-sm text-muted">{stampText(v.charges)}</p>
              <ChargesEditor view={v} />
            </Card>
            <div className="min-w-0 space-y-6">
              <Card className="p-5 md:p-6">
                <h2 className="text-lg font-semibold">درگاه پرداخت</h2>
                <p className="mb-4 mt-1 text-sm text-muted">{stampText(v.gateway)}</p>
                <GatewayEditor view={v} />
              </Card>
              <Card className="p-5">
                <h2 className="text-lg font-semibold">تاریخچه‌ی تنظیمات</h2>
                {v.history.length ? (
                  <ol className="mt-3 space-y-3 text-sm">
                    {v.history.map((h) => (
                      <li key={h.at + h.kind} className="border-s-2 border-border ps-3">
                        <div className="font-medium text-text-strong">{h.kind === 'charges' ? 'مالیات و هزینه‌ها' : 'درگاه پرداخت'}</div>
                        <div className="text-text">{h.summary}</div>
                        <div className="text-[13px] text-muted">{`${h.byName}، ${formatJalaliDateTime(new Date(h.at))}`}</div>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-2 text-sm text-muted">هنوز تغییری ثبت نشده؛ تنظیمات پیش‌فرض (بدون مالیات، پرداخت آنلاین غیرفعال) در کار است.</p>}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function stampText(s: { version: number; updatedAt: string | null; byName: string | null }) {
  return s.updatedAt ? `نسخه‌ی ${n(s.version)}، ${s.byName}، ${formatJalaliDateTime(new Date(s.updatedAt))}` : 'هنوز ذخیره نشده؛ پیش‌فرض در کار است.';
}
