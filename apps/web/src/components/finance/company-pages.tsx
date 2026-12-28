import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, type CompanyFinanceView, type OrderQuote, type OrderStatus, type OrderView, type PaymentStatus, type ShopCourse } from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card, StatePanel } from '@radar/ui';
import { ArrowRight, BookOpen, CheckCircle2, Clock, FileText, Receipt, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatToman } from '@/lib/format';
import { COMPANY_PROGRAM, companyCourseHref } from '@/components/learning/paths';
import { Breakdown, BuyPanel, OrderActions, PrintButton, RecheckButton } from './company-forms';
import { day } from './bits';
import { COMPANY_FINANCE, companyBuyHref, companyOrderHref, invoiceHref, proformaHref } from './paths';

const dateTime = (iso: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date(iso));
const fa = (n: number) => n.toLocaleString('fa-IR');

export function OrderBadge({ status }: { status: OrderStatus }) {
  const tone = status === 'paid' ? 'success' : status === 'awaiting_payment' ? 'warning' : status === 'cancelled' || status === 'expired' ? 'neutral' : 'primary';
  return <Badge dot tone={tone}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

function PaymentBadge({ status }: { status: PaymentStatus }) {
  const tone = status === 'succeeded' ? 'success' : status === 'failed' ? 'danger' : status === 'cancelled' ? 'neutral' : 'warning';
  return <Badge dot tone={tone}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 text-[14.5px] text-link hover:underline print:hidden">
      <ArrowRight className="size-4" aria-hidden /> {label}
    </Link>
  );
}

// ─── Shop + orders ───────────────────────────────────────────────────────────

export function CompanyFinancePage({ view }: { view: CompanyFinanceView }) {
  return (
    <div className="space-y-8">
      {!view.gatewayReady ? (
        <Alert tone="warning" title="پرداخت آنلاین فعلاً فعال نیست">می‌توانید سفارش ثبت کنید و پیش‌فاکتور بگیرید؛ پرداخت پس از فعال شدن درگاه ممکن می‌شود.</Alert>
      ) : null}
      <section aria-labelledby="shop-h" className="space-y-4">
        <div>
          <h2 id="shop-h" className="text-lg font-bold text-text-strong">دوره‌های قابل خرید</h2>
          <p className="mt-1 text-sm text-muted">دوره‌هایی که جزو برنامه‌ی شما نیستند و جداگانه فروخته می‌شوند. دوره‌ی خریداری‌شده برای همه‌ی اعضای شرکت باز می‌شود.</p>
        </div>
        {view.courses.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {view.courses.map((c) => <ShopCard key={c.courseId} c={c} />)}
          </ul>
        ) : (
          <Card><StatePanel className="py-12" icon={<ShoppingBag aria-hidden />} title="فعلاً دوره‌ای برای فروش نیست" description="وقتی دوره‌ی تازه‌ای برای فروش گذاشته شود، همین‌جا دیده می‌شود." /></Card>
        )}
      </section>

      <section aria-labelledby="orders-h" className="space-y-4">
        <h2 id="orders-h" className="text-lg font-bold text-text-strong">سفارش‌ها و فاکتورها</h2>
        {view.orders.length ? (
          <Card className="overflow-hidden p-0">
            <ul className="divide-y divide-border">
              {view.orders.map((o) => (
                <li key={o.id}>
                  <Link href={companyOrderHref(o.id)} className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-surface-2 sm:flex-row sm:items-center sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-text-strong">{o.title}</div>
                      <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-[13.5px] text-muted">
                        <span dir="ltr" className="whitespace-nowrap">{o.number}</span>
                        <span aria-hidden>·</span>
                        <span>{day(o.createdAt)}</span>
                        {o.invoiceNumber ? <><span aria-hidden>·</span><span className="whitespace-nowrap">فاکتور <span dir="ltr">{o.invoiceNumber}</span></span></> : null}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <span className="tabular font-semibold text-text-strong">{formatToman(o.totalIrr)}</span>
                      <OrderBadge status={o.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Card><StatePanel className="py-12" icon={<Receipt aria-hidden />} title="هنوز سفارشی ثبت نشده است" description="پس از ثبت سفارش، پیش‌فاکتور، پرداخت‌ها و فاکتور هر خرید اینجا نگه داشته می‌شود." /></Card>
        )}
      </section>
    </div>
  );
}

function ShopCard({ c }: { c: ShopCourse }) {
  const action =
    c.state === 'owned' ? (
      <Link href={companyCourseHref(c.courseId)} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>ورود به دوره</Link>
    ) : c.state === 'included' ? (
      <Link href={companyCourseHref(c.courseId)} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>جزو برنامه‌ی شما</Link>
    ) : c.state === 'awaiting_payment' && c.orderId ? (
      <Link href={companyOrderHref(c.orderId)} className={buttonVariants({ size: 'sm' })}>ادامه‌ی پرداخت</Link>
    ) : (
      <Link href={companyBuyHref(c.courseId)} className={buttonVariants({ size: 'sm' })}>خرید دوره</Link>
    );
  return (
    <li>
      <Card className="flex h-full flex-col gap-3 p-5">
        {c.coverImageUrl ? <img src={c.coverImageUrl} alt="" className="aspect-video w-full rounded-card object-cover" loading="lazy" /> : null}
        <div className="flex items-start justify-between gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-primary-soft text-link"><BookOpen className="size-5" aria-hidden /></span>
          {c.state === 'owned' ? <Badge dot tone="success">خریداری شد</Badge> : c.state === 'included' ? <Badge dot tone="primary">رایگان در برنامه</Badge> : c.state === 'awaiting_payment' ? <Badge dot tone="warning">در انتظار پرداخت</Badge> : null}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-text-strong">{c.title}</h3>
          {c.summary ? <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted">{c.summary}</p> : null}
          <p className="mt-2 text-[13px] text-muted">{fa(c.lessons)} درس{c.minutes ? ` · ${fa(c.minutes)} دقیقه` : ''}</p>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          {c.state === 'included' || c.state === 'owned' ? <span /> : <span className="tabular font-bold text-text-strong">{formatToman(c.priceIrr)}</span>}
          {action}
        </div>
      </Card>
    </li>
  );
}

// ─── Buy ─────────────────────────────────────────────────────────────────────

export function BuyPage({ quote }: { quote: OrderQuote }) {
  return (
    <div className="space-y-6">
      <Back href={COMPANY_FINANCE} label="خرید و پرداخت" />
      <div>
        <h1 className="text-2xl font-bold md:text-[28px]">خرید دوره</h1>
        <p className="mt-1 text-muted">{quote.title}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="space-y-4 p-6">
          <h2 className="font-semibold text-text-strong">آنچه می‌خرید</h2>
          <ul className="space-y-3 text-[15px] leading-7 text-text">
            <li className="flex gap-2"><CheckCircle2 className="mt-1 size-4 shrink-0 text-success" aria-hidden /> دسترسی همه‌ی اعضای شرکت به دوره‌ی «{quote.title}» در مرکز آموزش</li>
            <li className="flex gap-2"><CheckCircle2 className="mt-1 size-4 shrink-0 text-success" aria-hidden /> پیش‌فاکتور بلافاصله پس از ثبت سفارش و فاکتور پس از پرداخت موفق</li>
            <li className="flex gap-2"><Clock className="mt-1 size-4 shrink-0 text-muted" aria-hidden /> سفارش پرداخت‌نشده پس از ۴۸ ساعت منقضی می‌شود</li>
          </ul>
        </Card>
        <Card className="p-6"><BuyPanel initial={quote} /></Card>
      </div>
    </div>
  );
}

export function BuyBlocked({ message }: { message: string }) {
  return (
    <div className="space-y-6">
      <Back href={COMPANY_FINANCE} label="خرید و پرداخت" />
      <Card><StatePanel className="py-14" icon={<BookOpen aria-hidden />} title="خرید این دوره لازم نیست" description={message} action={<Link href={COMPANY_PROGRAM} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>رفتن به مرکز آموزش</Link>} /></Card>
    </div>
  );
}

// ─── Order ───────────────────────────────────────────────────────────────────

export function OrderPage({ order, paymentId }: { order: OrderView; paymentId: string | null }) {
  const attempt = paymentId ? order.payments.find((p) => p.id === paymentId) : undefined;
  const paid = order.status === 'paid' || order.status === 'partially_refunded' || order.status === 'refunded';
  return (
    <div className="space-y-6">
      <Back href={COMPANY_FINANCE} label="خرید و پرداخت" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted">سفارش <span dir="ltr">{order.number}</span></p>
          <h1 className="mt-1 text-2xl font-bold md:text-[28px]">{order.title}</h1>
        </div>
        <OrderBadge status={order.status} />
      </div>

      {attempt ? <AttemptResult status={attempt.status} referenceId={attempt.referenceId} message={attempt.message} courseId={order.courseId} /> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <h2 className="font-semibold text-text-strong">جزئیات مبلغ</h2>
            <Breakdown b={order.breakdown} code={order.discountCode} />
          </Card>
          <Card className="p-0">
            <h2 className="px-6 pt-5 font-semibold text-text-strong">پرداخت‌ها</h2>
            {order.payments.length ? (
              <ul className="mt-3 divide-y divide-border">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><PaymentBadge status={p.status} /> <span className="tabular text-[15px] text-text">{formatToman(p.amountIrr)}</span></div>
                      <div className="mt-1 text-[13px] text-muted">
                        {dateTime(p.createdAt)}
                        {p.referenceId ? <> · کد پیگیری <span dir="ltr" className="font-medium text-text">{p.referenceId}</span></> : null}
                      </div>
                      {p.message ? <p className="mt-1 text-[13px] text-muted">{p.message}</p> : null}
                    </div>
                    {p.canVerify ? <RecheckButton orderId={order.id} paymentId={p.id} /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-6 pt-2 pb-5 text-sm text-muted">هنوز پرداختی انجام نشده است.</p>
            )}
          </Card>
          {order.refunds.length ? (
            <Card className="p-0">
              <h2 className="px-6 pt-5 font-semibold text-text-strong">استردادها</h2>
              <ul className="mt-3 divide-y divide-border">
                {order.refunds.map((r) => (
                  <li key={r.number} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-4">
                    <span className="tabular text-[15px] text-text">{formatToman(r.amountIrr)}</span>
                    <span className="text-[13px] text-muted">
                      {dateTime(r.createdAt)} · <span dir="ltr">{r.number}</span>
                      {r.referenceId ? <> · کد پیگیری <span dir="ltr" className="font-medium text-text">{r.referenceId}</span></> : null}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="px-6 pb-5 text-[13px] text-muted">مبلغ به همان کارتی برمی‌گردد که با آن پرداخت شده بود؛ زمان رسیدن آن به حساب به بانک بستگی دارد.</p>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <dl className="space-y-2 text-[14.5px]">
              <Meta label="ثبت" value={`${dateTime(order.createdAt)} · ${order.createdByName}`} />
              {order.status === 'awaiting_payment' ? <Meta label="مهلت پرداخت" value={dateTime(order.expiresAt)} /> : null}
              {order.paidAt ? <Meta label="پرداخت" value={dateTime(order.paidAt)} /> : null}
            </dl>
            <OrderActions order={order} />
            {paid && order.courseId ? (
              <Link href={companyCourseHref(order.courseId)} className={buttonVariants({ variant: 'accent', className: 'w-full' })}>ورود به دوره</Link>
            ) : null}
          </Card>
          <Card className="space-y-2 p-6">
            <h2 className="font-semibold text-text-strong">اسناد</h2>
            <DocLink href={proformaHref(order.id)} label="پیش‌فاکتور" number={order.proformaNumber} />
            {order.invoiceNumber ? <DocLink href={invoiceHref(order.id)} label="فاکتور فروش" number={order.invoiceNumber} /> : <p className="text-[13.5px] text-muted">فاکتور پس از پرداخت موفق صادر می‌شود.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end text-text">{value}</dd>
    </div>
  );
}

function DocLink({ href, label, number }: { href: string; label: string; number: string }) {
  return (
    <Link href={href} className="flex min-h-11 items-center gap-3 rounded-[10px] px-2 hover:bg-surface-2">
      <FileText className="size-5 text-link" aria-hidden />
      <span className="flex-1 text-[15px] text-text">{label}</span>
      <span dir="ltr" className="text-[13px] text-muted">{number}</span>
    </Link>
  );
}

function AttemptResult({ status, referenceId, message, courseId }: { status: PaymentStatus; referenceId: string | null; message: string | null; courseId: string | null }) {
  if (status === 'succeeded') {
    return (
      <Alert tone="success" title="پرداخت موفق بود">
        {referenceId ? <>کد پیگیری بانک: <span dir="ltr" className="font-semibold">{referenceId}</span>. </> : null}
        فاکتور صادر شد{courseId ? ' و دوره برای همه‌ی اعضای شرکت باز است' : ''}.
      </Alert>
    );
  }
  if (status === 'cancelled') return <Alert tone="warning" title="پرداخت انجام نشد">{message ?? 'از پرداخت در درگاه انصراف دادید.'} مبلغی کسر نشده است؛ می‌توانید دوباره پرداخت کنید.</Alert>;
  if (status === 'failed') return <Alert tone="danger" title="پرداخت ناموفق بود">{message ?? 'بانک پرداخت را تأیید نکرد.'} اگر مبلغی کسر شده باشد، بانک آن را برمی‌گرداند.</Alert>;
  return <Alert tone="info" title="نتیجه‌ی پرداخت هنوز معلوم نیست">بانک هنوز نتیجه را اعلام نکرده است. چند دقیقه بعد «بررسی دوباره» را بزنید؛ تا روشن شدن نتیجه، دوباره پرداخت نکنید.</Alert>;
}

// ─── Documents (proforma / invoice), printable ───────────────────────────────

export function OrderDocument({ order, kind, seller }: { order: OrderView; kind: 'proforma' | 'invoice'; seller: string }) {
  const invoice = kind === 'invoice';
  const number = invoice ? order.invoiceNumber! : order.proformaNumber;
  const issued = invoice ? order.invoiceIssuedAt! : order.createdAt;
  const b = order.breakdown;
  const paidRef = order.payments.find((p) => p.status === 'succeeded')?.referenceId ?? null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Back href={companyOrderHref(order.id)} label={`سفارش ${order.number}`} />
        <PrintButton />
      </div>
      <Card className="mx-auto max-w-[820px] space-y-6 p-6 md:p-10 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div>
            <h1 className="text-2xl font-bold">{invoice ? 'فاکتور فروش' : 'پیش‌فاکتور'}</h1>
            {!invoice ? <p className="mt-1 text-sm text-muted">این پیش‌فاکتور رسید پرداخت نیست و تا {dateTime(order.expiresAt)} اعتبار دارد.</p> : null}
          </div>
          <dl className="space-y-1 text-sm">
            <div className="flex gap-2"><dt className="text-muted">شماره:</dt><dd dir="ltr" className="font-semibold">{number}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">تاریخ:</dt><dd>{day(issued)}</dd></div>
            <div className="flex gap-2"><dt className="text-muted">سفارش:</dt><dd dir="ltr">{order.number}</dd></div>
          </dl>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          <Party title="فروشنده">
            <p className="font-semibold text-text-strong">{seller}</p>
            <p className="text-[13px] text-muted">[جای‌گذار] شناسه‌ی ملی، کد اقتصادی و نشانی فروشنده پس از اعلام، اینجا چاپ می‌شود.</p>
          </Party>
          <Party title="خریدار">
            <p className="font-semibold text-text-strong">{order.buyer.companyName}</p>
            <dl className="space-y-0.5 text-[13px] text-muted">
              {order.buyer.nationalId ? <div>شناسه‌ی ملی: <span dir="ltr">{order.buyer.nationalId}</span></div> : null}
              {order.buyer.registrationNo ? <div>شماره‌ی ثبت: <span dir="ltr">{order.buyer.registrationNo}</span></div> : null}
              {order.buyer.city ? <div>شهر: {order.buyer.city}</div> : null}
              {order.buyer.contactPhone ? <div>تلفن: <span dir="ltr">{order.buyer.contactPhone}</span></div> : null}
            </dl>
          </Party>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-[14.5px]">
            <thead>
              <tr className="border-b border-border text-start text-[13px] text-muted">
                <th className="py-2 text-start font-medium">شرح</th>
                <th className="py-2 text-start font-medium">تعداد</th>
                <th className="py-2 text-end font-medium">مبلغ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr><td className="py-3">دوره‌ی آموزشی «{order.title}»</td><td className="py-3">۱</td><td className="tabular py-3 text-end">{formatToman(b.baseIrr)}</td></tr>
              {b.discountIrr ? <tr><td className="py-3">تخفیف{order.discountCode ? <> (<span dir="ltr">{order.discountCode}</span>)</> : null}</td><td /><td className="tabular py-3 text-end">− {formatToman(b.discountIrr)}</td></tr> : null}
              {b.charges.map((c) => (
                <tr key={c.label}><td className="py-3">{c.label} ({new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(c.percentBp / 100)}٪)</td><td /><td className="tabular py-3 text-end">+ {formatToman(c.amountIrr)}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border-strong font-bold text-text-strong"><td className="py-3" colSpan={2}>{invoice ? 'جمع پرداخت‌شده' : 'مبلغ قابل پرداخت'}</td><td className="tabular py-3 text-end">{formatToman(b.totalIrr)}</td></tr>
            </tfoot>
          </table>
        </div>

        <footer className="space-y-1 border-t border-border pt-4 text-[13px] leading-6 text-muted">
          <p>مبالغ به تومان است (ثبت در سیستم به ریال). قیمت، تخفیف و مالیات در لحظه‌ی ثبت سفارش ثابت شده‌اند.</p>
          {invoice ? <p>پرداخت آنلاین در {day(order.paidAt!)}{paidRef ? <> · کد پیگیری بانک <span dir="ltr">{paidRef}</span></> : null}</p> : null}
        </footer>
      </Card>
    </div>
  );
}

function Party({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1 rounded-[12px] border border-border p-4">
      <div className="text-[13px] text-muted">{title}</div>
      {children}
    </div>
  );
}
