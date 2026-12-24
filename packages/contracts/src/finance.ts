import { z } from 'zod';
import { toAsciiDigits } from './auth.js';
import { JALALI_MONTHS, jalaliToYmd, YMD, ymdToJalali } from './jalali.js';

/**
 * Finance & online payments (Global Finance spec; Admin §8). One centralised core used by every workspace.
 * 7.1a: course pricing, tax and additional charges, the payment gateway setting and discount codes (P-56).
 * Orders, proforma/final invoices and payments come in 7.1b; refunds, transactions and reports in 7.1c.
 *
 * Money is stored as integer IRR and entered/displayed in Toman (P-05). Percentages are basis points (1% = 100).
 */

export const CURRENCY = 'IRR' as const;
export const FINANCE_LIMITS = {
  priceTomanMax: 100_000_000_000,
  chargesMax: 3,
  chargeLabelMin: 2,
  chargeLabelMax: 60,
  codeMin: 4,
  codeMax: 24,
  descriptionMax: 200,
  merchantMax: 64,
  usesMax: 1_000_000,
  offeringsPerCode: 50,
} as const;
const L = FINANCE_LIMITS;
const fa = (n: number) => n.toLocaleString('fa-IR');
const optionalYmd = z.union([z.string().regex(YMD, 'تاریخ معتبر نیست.'), z.literal(''), z.null()]).optional().transform((v) => (v ? v : null));
const optionalId = z.union([z.uuid(), z.literal(''), z.null()]).optional().transform((v) => (v ? v : null));

/** A whole number typed with Persian or Latin digits and thousands separators; empty → null. */
const digits = (label: string, min: number, max: number) =>
  z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v) => (v === null || v === undefined ? '' : toAsciiDigits(String(v)).replace(/[,٬\s]/g, '')))
    .pipe(z.string().regex(/^\d*$/, `${label} باید عدد صحیح باشد.`))
    .transform((v) => (v === '' ? null : Number(v)))
    .pipe(z.number().int().min(min, `${label} دست‌کم ${fa(min)} است.`).max(max, `${label} حداکثر ${fa(max)} است.`).nullable());

/** A percentage with up to two decimals («۹»، «۷٫۵»), returned in basis points; empty → null. */
const percentBp = (label: string, min: number) =>
  z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v) => (v === null || v === undefined ? '' : toAsciiDigits(String(v)).replace(/[٫/]/g, '.').trim()))
    .pipe(z.string().regex(/^(\d{1,3}(\.\d{1,2})?)?$/, `${label} عددی بین ${fa(min)} و ۱۰۰ با حداکثر دو رقم اعشار است.`))
    .transform((v) => (v === '' ? null : Math.round(Number(v) * 100)))
    .pipe(z.number().int().min(min * 100, `${label} دست‌کم ${fa(min)} درصد است.`).max(10_000, `${label} حداکثر ۱۰۰ درصد است.`).nullable());

/** «۹٪»، «۷٫۵٪» */
export function formatPercent(bp: number): string {
  return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(bp / 100)}٪`;
}

// ─── Offerings (course pricing) ───────────────────────────────────────────────

export const OFFERING_STATUSES = ['draft', 'on_sale', 'paused', 'archived'] as const;
export type OfferingStatus = (typeof OFFERING_STATUSES)[number];
export const OFFERING_STATUS_LABELS: Record<OfferingStatus, string> = {
  draft: 'پیش‌نویس',
  on_sale: 'در حال فروش',
  paused: 'فروش متوقف',
  archived: 'بایگانی',
};

/** Save a course's price and sale status. The price is typed in Toman; the version guards concurrent edits. */
export const offeringSaveSchema = z
  .object({
    priceToman: digits('قیمت', 1_000, L.priceTomanMax),
    status: z.enum(OFFERING_STATUSES),
    version: z.number().int().min(0),
  })
  .superRefine((v, ctx) => {
    if (v.status === 'on_sale' && v.priceToman === null) ctx.addIssue({ code: 'custom', path: ['priceToman'], message: 'برای فروش، قیمت را به تومان وارد کنید.' });
  });
export type OfferingSaveInput = z.input<typeof offeringSaveSchema>;

export interface OfferingChange {
  priceIrr: number | null;
  status: OfferingStatus;
  byName: string;
  at: string;
}

export interface OfferingRow {
  courseId: string;
  courseTitle: string;
  /** The course itself (learning): only a published course can be on sale. */
  courseStatus: 'draft' | 'published' | 'archived';
  priceIrr: number | null;
  status: OfferingStatus;
  currency: typeof CURRENCY;
  /** 0 until the first save. */
  version: number;
  updatedAt: string | null;
  history: OfferingChange[];
}

export interface ProgramPriceRow {
  id: string;
  title: string;
  priceIrr: number | null;
}

export interface FinancePricingView {
  canManage: boolean;
  courses: OfferingRow[];
  /** Program fees are set in each program's settings (P-20); shown here read-only. */
  programs: ProgramPriceRow[];
}

// ─── Tax and additional charges ───────────────────────────────────────────────

export const CHARGE_BASES = ['base', 'after_discount'] as const;
export type ChargeBase = (typeof CHARGE_BASES)[number];
export const CHARGE_BASE_LABELS: Record<ChargeBase, string> = {
  base: 'روی مبلغ پایه',
  after_discount: 'روی مبلغ پس از تخفیف',
};

export const chargeSchema = z.object({
  label: z.string().trim().min(L.chargeLabelMin, 'عنوان را بنویسید.').max(L.chargeLabelMax, `عنوان حداکثر ${fa(L.chargeLabelMax)} نویسه است.`),
  percent: percentBp('درصد', 0).refine((v) => v !== null, 'درصد را وارد کنید؛ اگر چیزی دریافت نمی‌شود صفر بگذارید.'),
  base: z.enum(CHARGE_BASES),
  enabled: z.boolean(),
});
export const chargesSaveSchema = z.object({
  charges: z.array(chargeSchema).max(L.chargesMax, `حداکثر ${fa(L.chargesMax)} ردیف.`),
  version: z.number().int().min(0),
});
export type ChargesSaveInput = z.input<typeof chargesSaveSchema>;

export interface Charge {
  label: string;
  /** Basis points: 900 = 9%. */
  percentBp: number;
  base: ChargeBase;
  enabled: boolean;
}

// ─── Payment gateway ──────────────────────────────────────────────────────────

/** Only the test gateway exists until hamed picks a payment provider (P-56); a real adapter joins this list. */
export const GATEWAY_PROVIDERS = ['test'] as const;
export type GatewayProvider = (typeof GATEWAY_PROVIDERS)[number];
export const GATEWAY_PROVIDER_LABELS: Record<GatewayProvider, string> = {
  test: 'درگاه آزمایشی (بدون پول واقعی)',
};

export const gatewaySaveSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(GATEWAY_PROVIDERS),
  merchantId: z.string().trim().max(L.merchantMax, `حداکثر ${fa(L.merchantMax)} نویسه.`).optional().default(''),
  version: z.number().int().min(0),
});
export type GatewaySaveInput = z.input<typeof gatewaySaveSchema>;

export interface GatewaySetting {
  enabled: boolean;
  provider: GatewayProvider;
  merchantId: string;
}

export interface SettingStamp {
  /** Number of saved versions; 0 = never saved (defaults). */
  version: number;
  updatedAt: string | null;
  byName: string | null;
}

export interface FinanceSettingsHistoryRow {
  kind: 'charges' | 'gateway';
  summary: string;
  byName: string;
  at: string;
}

export interface FinanceSettingsView {
  canConfigure: boolean;
  charges: SettingStamp & { items: Charge[] };
  gateway: SettingStamp &
    GatewaySetting & {
      /** Whether this server may use the test gateway (never on production unless explicitly allowed). */
      testAllowed: boolean;
      /** The provider's secret keys come from server environment, never from this form. */
      credentialsReady: boolean;
    };
  history: FinanceSettingsHistoryRow[];
}

// ─── Discount codes ───────────────────────────────────────────────────────────

export const DISCOUNT_KINDS = ['percent', 'fixed'] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];
export const DISCOUNT_KIND_LABELS: Record<DiscountKind, string> = { percent: 'درصدی', fixed: 'مبلغ ثابت' };

/** Eligible customer groups (by the company's lifecycle level); `all` = every company account. */
export const DISCOUNT_AUDIENCES = ['all', 'registered', 'applicant', 'participant', 'graduated'] as const;
export type DiscountAudience = (typeof DISCOUNT_AUDIENCES)[number];
export const DISCOUNT_AUDIENCE_LABELS: Record<DiscountAudience, string> = {
  all: 'همه‌ی شرکت‌ها',
  registered: 'ثبت‌نام‌شده‌ها',
  applicant: 'متقاضیان',
  participant: 'شرکت‌کنندگان فعال',
  graduated: 'فارغ‌التحصیلان',
};

export const DISCOUNT_STATES = ['active', 'scheduled', 'expired', 'used_up', 'inactive'] as const;
export type DiscountState = (typeof DISCOUNT_STATES)[number];
export const DISCOUNT_STATE_LABELS: Record<DiscountState, string> = {
  active: 'فعال',
  scheduled: 'هنوز شروع نشده',
  expired: 'منقضی',
  used_up: 'سقف استفاده پر شد',
  inactive: 'غیرفعال',
};

const CODE = /^[A-Z0-9][A-Z0-9-]*$/;
export const discountCodeSchema = z
  .object({
    code: z
      .string()
      .transform((v) => toAsciiDigits(v).trim().toUpperCase())
      .pipe(
        z
          .string()
          .min(L.codeMin, `کد دست‌کم ${fa(L.codeMin)} نویسه است.`)
          .max(L.codeMax, `کد حداکثر ${fa(L.codeMax)} نویسه است.`)
          .regex(CODE, 'کد فقط حروف لاتین، رقم و خط تیره دارد.'),
      ),
    description: z.string().trim().max(L.descriptionMax, `حداکثر ${fa(L.descriptionMax)} نویسه.`).optional().default(''),
    kind: z.enum(DISCOUNT_KINDS),
    percent: percentBp('درصد تخفیف', 1),
    amountToman: digits('مبلغ تخفیف', 1_000, L.priceTomanMax),
    maxDiscountToman: digits('سقف تخفیف', 1_000, L.priceTomanMax),
    validFrom: optionalYmd,
    validTo: optionalYmd,
    maxUses: digits('سقف استفاده', 1, L.usesMax),
    oncePerCompany: z.boolean(),
    audience: z.enum(DISCOUNT_AUDIENCES),
    companyId: optionalId,
    offeringIds: z.array(z.uuid()).max(L.offeringsPerCode, `حداکثر ${fa(L.offeringsPerCode)} دوره.`).optional().default([]),
    active: z.boolean(),
    version: z.number().int().min(0).optional().default(0),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'percent' && v.percent === null) ctx.addIssue({ code: 'custom', path: ['percent'], message: 'درصد تخفیف را وارد کنید.' });
    if (v.kind === 'fixed' && v.amountToman === null) ctx.addIssue({ code: 'custom', path: ['amountToman'], message: 'مبلغ تخفیف را به تومان وارد کنید.' });
    if (v.validFrom && v.validTo && v.validTo < v.validFrom) ctx.addIssue({ code: 'custom', path: ['validTo'], message: 'پایان اعتبار نمی‌تواند پیش از شروع آن باشد.' });
  })
  .transform((v) => ({
    ...v,
    percent: v.kind === 'percent' ? v.percent : null,
    amountToman: v.kind === 'fixed' ? v.amountToman : null,
    maxDiscountToman: v.kind === 'percent' ? v.maxDiscountToman : null,
  }));
export type DiscountCodeInput = z.input<typeof discountCodeSchema>;
export type DiscountCodeData = z.output<typeof discountCodeSchema>;

export interface DiscountCodeRow {
  id: string;
  code: string;
  description: string;
  kind: DiscountKind;
  percentBp: number | null;
  amountIrr: number | null;
  maxDiscountIrr: number | null;
  validFrom: string | null;
  validTo: string | null;
  maxUses: number | null;
  /** Paid orders that used the code (orders arrive in 7.1b). */
  used: number;
  oncePerCompany: boolean;
  audience: DiscountAudience;
  company: { id: string; name: string } | null;
  offerings: { courseId: string; title: string }[];
  active: boolean;
  state: DiscountState;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDiscountsView {
  canManage: boolean;
  codes: DiscountCodeRow[];
  /** Courses that have a price, for targeting. */
  courses: { courseId: string; title: string }[];
  companies: { id: string; name: string }[];
}

/** Whether a code can be used today (Tehran date `today`), ignoring the customer. */
export function discountState(c: { active: boolean; validFrom: string | null; validTo: string | null; maxUses: number | null; used: number }, today: string): DiscountState {
  if (!c.active) return 'inactive';
  if (c.validTo && c.validTo < today) return 'expired';
  if (c.maxUses !== null && c.used >= c.maxUses) return 'used_up';
  if (c.validFrom && c.validFrom > today) return 'scheduled';
  return 'active';
}

/** «۱۵٪ (تا ۵۰۰٬۰۰۰ تومان)» or «۲۰۰٬۰۰۰ تومان». */
export function discountValueLabel(c: Pick<DiscountCodeRow, 'kind' | 'percentBp' | 'amountIrr' | 'maxDiscountIrr'>): string {
  const toman = (irr: number) => `${fa(Math.round(irr / 10))} تومان`;
  if (c.kind === 'fixed') return toman(c.amountIrr ?? 0);
  const p = formatPercent(c.percentBp ?? 0);
  return c.maxDiscountIrr ? `${p} (تا ${toman(c.maxDiscountIrr)})` : p;
}

// ─── Price calculation (the backend is the only authority; also used for previews) ──────────

export interface PriceLine {
  label: string;
  percentBp: number;
  base: ChargeBase;
  amountIrr: number;
}
export interface PriceBreakdown {
  baseIrr: number;
  discountIrr: number;
  charges: PriceLine[];
  totalIrr: number;
}

/**
 * Base − discount + each enabled charge (on the base or on the discounted amount). Whole rials; a percent
 * discount rounds down (never more than offered) and is capped by its ceiling; charges round half up.
 */
export function priceBreakdown(baseIrr: number, discount: { kind: DiscountKind; percentBp: number | null; amountIrr: number | null; maxDiscountIrr: number | null } | null, charges: Charge[]): PriceBreakdown {
  let discountIrr = 0;
  if (discount) {
    discountIrr = discount.kind === 'fixed' ? (discount.amountIrr ?? 0) : Math.floor((baseIrr * (discount.percentBp ?? 0)) / 10_000);
    if (discount.kind === 'percent' && discount.maxDiscountIrr !== null) discountIrr = Math.min(discountIrr, discount.maxDiscountIrr);
    discountIrr = Math.min(discountIrr, baseIrr);
  }
  const after = baseIrr - discountIrr;
  const lines = charges
    .filter((c) => c.enabled && c.percentBp > 0)
    .map((c) => ({ label: c.label, percentBp: c.percentBp, base: c.base, amountIrr: Math.round(((c.base === 'base' ? baseIrr : after) * c.percentBp) / 10_000) }));
  return { baseIrr, discountIrr, charges: lines, totalIrr: after + lines.reduce((s, l) => s + l.amountIrr, 0) };
}

// ─── Hub ──────────────────────────────────────────────────────────────────────

export interface FinanceOverview {
  coursesOnSale: number;
  coursesPriced: number;
  activeCodes: number;
  gateway: GatewaySetting & { testAllowed: boolean };
  chargesEnabled: number;
  canConfigure: boolean;
  canManage: boolean;
}


// ─── Orders, invoices and payments (7.1b, P-57) ───────────────────────────────

export const ORDER_STATUSES = ['awaiting_payment', 'paid', 'cancelled', 'expired', 'partially_refunded', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: 'در انتظار پرداخت',
  paid: 'پرداخت‌شده',
  cancelled: 'لغو شد',
  expired: 'منقضی',
  partially_refunded: 'بخشی مسترد شد',
  refunded: 'مسترد شد',
};
/** Unpaid orders lapse after this long; the company can order again at the then-current price. */
export const ORDER_TTL_HOURS = 48;

export const PAYMENT_STATUSES = ['pending', 'succeeded', 'failed', 'cancelled', 'unknown'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'در انتظار بازگشت از درگاه',
  succeeded: 'موفق',
  failed: 'ناموفق',
  cancelled: 'انصراف در درگاه',
  unknown: 'در انتظار تأیید',
};

const codeInput = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v ? toAsciiDigits(v).trim().toUpperCase() : ''));

export const orderQuoteSchema = z.object({ courseId: z.uuid(), code: codeInput });
export const orderCreateSchema = orderQuoteSchema;
export type OrderQuoteInput = z.input<typeof orderQuoteSchema>;
export const orderPaySchema = z.object({ idempotencyKey: z.string().min(8).max(64) });
export const orderCancelSchema = z.object({ version: z.number().int().min(1) });
export const testGatewaySchema = z.object({ outcome: z.enum(['paid', 'cancelled']) });

export interface OrderQuote {
  courseId: string;
  title: string;
  breakdown: PriceBreakdown;
  /** The applied code, or why it was not applied. */
  discount: { code: string; applied: boolean; message: string | null } | null;
  currency: typeof CURRENCY;
}

export type ShopCourseState = 'available' | 'included' | 'owned' | 'awaiting_payment';
export interface ShopCourse {
  coverImageUrl?: string;
  courseId: string;
  title: string;
  summary: string;
  lessons: number;
  minutes: number;
  priceIrr: number;
  state: ShopCourseState;
  /** The open order, when awaiting payment. */
  orderId: string | null;
}

export interface OrderRow {
  id: string;
  number: string;
  title: string;
  totalIrr: number;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  invoiceNumber: string | null;
}

export interface PaymentView {
  id: string;
  provider: GatewayProvider;
  amountIrr: number;
  status: PaymentStatus;
  /** Bank reference number of a successful payment. */
  referenceId: string | null;
  message: string | null;
  createdAt: string;
  verifiedAt: string | null;
  canVerify: boolean;
}

export interface BuyerSnapshot {
  companyName: string;
  nationalId: string | null;
  registrationNo: string | null;
  city: string | null;
  contactPhone: string | null;
}

export interface OrderView {
  id: string;
  /** Refunds, company-facing (amount, date and bank reference; the internal reason stays with finance). */
  refunds: { number: string; amountIrr: number; createdAt: string; referenceId: string | null }[];
  number: string;
  proformaNumber: string;
  invoiceNumber: string | null;
  title: string;
  courseId: string | null;
  buyer: BuyerSnapshot;
  breakdown: PriceBreakdown;
  discountCode: string | null;
  currency: typeof CURRENCY;
  status: OrderStatus;
  createdAt: string;
  createdByName: string;
  expiresAt: string;
  paidAt: string | null;
  invoiceIssuedAt: string | null;
  payments: PaymentView[];
  canPay: boolean;
  canCancel: boolean;
  /** Why online payment cannot start right now (gateway off), shown instead of the button. */
  payBlocked: string | null;
  version: number;
}

export interface CompanyFinanceView {
  companyName: string;
  courses: ShopCourse[];
  orders: OrderRow[];
  gatewayReady: boolean;
}

/** «RD-000123» style numbers for people; the database keeps plain sequences. */
export const orderNumber = (seq: number) => `RD-${String(seq).padStart(6, '0')}`;
export const proformaNumber = (seq: number) => `PF-${String(seq).padStart(6, '0')}`;
export const invoiceNumber = (seq: number) => `INV-${String(seq).padStart(6, '0')}`;

// ─── Admin: orders, transactions and refunds (7.1c, P-58) ─────────────────────

export const REFUND_LIMITS = { reasonMin: 5, reasonMax: 500 } as const;
export const REFUND_STATUSES = ['pending', 'succeeded', 'failed'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];
export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = { pending: 'در جریان', succeeded: 'مسترد شد', failed: 'ناموفق' };
export const refundNumber = (seq: number) => `RF-${String(seq).padStart(6, '0')}`;

/** Full refund of what is left on a payment, or a partial amount in Toman. Checked again on the server. */
export const refundSchema = z
  .object({
    full: z.boolean(),
    amountToman: digits('مبلغ استرداد', 1, L.priceTomanMax),
    reason: z.string().trim().min(REFUND_LIMITS.reasonMin, `دلیل استرداد را دست‌کم در ${fa(REFUND_LIMITS.reasonMin)} حرف بنویسید.`).max(REFUND_LIMITS.reasonMax, `دلیل حداکثر ${fa(REFUND_LIMITS.reasonMax)} حرف است.`),
    idempotencyKey: z.string().min(8).max(64),
    version: z.number().int().min(1),
  })
  .superRefine((v, ctx) => {
    if (!v.full && v.amountToman === null) ctx.addIssue({ code: 'custom', path: ['amountToman'], message: 'مبلغ استرداد را بنویسید.' });
  });
export type RefundInput = z.input<typeof refundSchema>;

export const ADMIN_ORDER_FILTERS = ['all', 'awaiting_payment', 'paid', 'refunds', 'closed'] as const;
export type AdminOrderFilter = (typeof ADMIN_ORDER_FILTERS)[number];
export const ADMIN_ORDER_FILTER_LABELS: Record<AdminOrderFilter, string> = {
  all: 'همه',
  awaiting_payment: 'در انتظار پرداخت',
  paid: 'پرداخت‌شده',
  refunds: 'استرداد',
  closed: 'لغو یا منقضی',
};
export const adminOrderQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  status: z.enum(ADMIN_ORDER_FILTERS).optional().default('all'),
  company: z.union([z.uuid(), z.literal('')]).optional().default(''),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
});
export type AdminOrderQuery = z.output<typeof adminOrderQuerySchema>;

export const ADMIN_PAYMENT_FILTERS = ['all', 'succeeded', 'open', 'failed', 'duplicate', 'refunded'] as const;
export type AdminPaymentFilter = (typeof ADMIN_PAYMENT_FILTERS)[number];
export const ADMIN_PAYMENT_FILTER_LABELS: Record<AdminPaymentFilter, string> = {
  all: 'همه',
  succeeded: 'موفق',
  open: 'نامعلوم یا در جریان',
  failed: 'ناموفق یا انصراف',
  duplicate: 'پرداخت تکراری',
  refunded: 'دارای استرداد',
};
export const adminPaymentQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  status: z.enum(ADMIN_PAYMENT_FILTERS).optional().default('all'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
});
export type AdminPaymentQuery = z.output<typeof adminPaymentQuerySchema>;

export interface AdminOrderRow extends OrderRow {
  companyId: string;
  companyName: string;
  refundedIrr: number;
}
export interface AdminOrdersPage {
  items: AdminOrderRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Set when the list is filtered to one company. */
  company: { id: string; name: string } | null;
  totals: { paidIrr: number; refundedIrr: number; awaiting: number };
}

export interface RefundView {
  id: string;
  number: string;
  paymentId: string;
  amountIrr: number;
  status: RefundStatus;
  reason: string;
  referenceId: string | null;
  message: string | null;
  createdAt: string;
  createdByName: string;
}
export interface AdminPaymentView extends PaymentView {
  authority: string | null;
  /** Money for an order that was already paid; to be refunded. */
  duplicate: boolean;
  refundedIrr: number;
  /** What can still be refunded (0 when nothing or not a successful payment). */
  refundableIrr: number;
}
export interface AdminOrderView extends Omit<OrderView, 'payments' | 'canPay' | 'canCancel' | 'payBlocked'> {
  companyId: string;
  payments: AdminPaymentView[];
  refunds: RefundView[];
  refundedIrr: number;
  /** Whether the course access was taken back by a full refund. */
  accessRevoked: boolean;
  canRefund: boolean;
}

export interface AdminPaymentRow {
  id: string;
  orderId: string;
  orderNumber: string;
  companyName: string;
  title: string;
  provider: GatewayProvider;
  amountIrr: number;
  status: PaymentStatus;
  referenceId: string | null;
  duplicate: boolean;
  refundedIrr: number;
  createdAt: string;
  verifiedAt: string | null;
}
export interface AdminPaymentsPage {
  items: AdminPaymentRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: { open: number; duplicate: number };
}


// ─── Financial reports and CSV exports (7.1d, P-59) ───────────────────────────

/** Longest range one report or export covers (two years), so a request never scans the whole history at once. */
export const FINANCE_REPORT_MAX_DAYS = 731;
/** Up to this many days the revenue chart has one bar per day; longer ranges get one bar per Jalali month. */
export const FINANCE_REPORT_DAILY_MAX = 31;
/** Rows in one CSV file; a larger range is refused with a hint to narrow it. */
export const FINANCE_EXPORT_MAX_ROWS = 50_000;

/** Whole days between two `YYYY-MM-DD` (inclusive count). */
export function ymdSpan(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}
export function addDaysYmd(ymd: string, days: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export const FINANCE_REPORT_PRESETS = ['30d', 'month', '90d', 'year'] as const;
export type FinanceReportPreset = (typeof FINANCE_REPORT_PRESETS)[number];
export const FINANCE_REPORT_PRESET_LABELS: Record<FinanceReportPreset, string> = {
  '30d': '۳۰ روز اخیر',
  month: 'این ماه',
  '90d': '۹۰ روز اخیر',
  year: 'امسال',
};
/** The from/to of a preset, as Tehran calendar days ending today (month and year are Jalali). */
export function financeReportPreset(preset: FinanceReportPreset, today: string): { from: string; to: string } {
  const j = ymdToJalali(today);
  if (preset === 'month') return { from: jalaliToYmd({ jy: j.jy, jm: j.jm, jd: 1 }), to: today };
  if (preset === 'year') return { from: jalaliToYmd({ jy: j.jy, jm: 1, jd: 1 }), to: today };
  return { from: addDaysYmd(today, preset === '30d' ? -29 : -89), to: today };
}

const reportYmd = z.union([z.string().regex(YMD, 'تاریخ معتبر نیست.'), z.literal('')]).optional().default('');
const reportBase = z.object({
  from: reportYmd,
  to: reportYmd,
  course: z.union([z.uuid(), z.literal('')]).optional().default(''),
  company: z.union([z.uuid(), z.literal('')]).optional().default(''),
});
const rangeOk = (v: { from: string; to: string }) => !v.from || !v.to || (v.from <= v.to && ymdSpan(v.from, v.to) <= FINANCE_REPORT_MAX_DAYS);
const rangeMessage = { message: 'بازه‌ی تاریخ معتبر نیست: «از» باید پیش از «تا» باشد و بازه حداکثر دو سال.', path: ['to'] };
export const financeReportQuerySchema = reportBase.refine(rangeOk, rangeMessage);
export type FinanceReportQuery = z.output<typeof financeReportQuerySchema>;

export const FINANCE_EXPORT_KINDS = ['orders', 'payments', 'refunds'] as const;
export type FinanceExportKind = (typeof FINANCE_EXPORT_KINDS)[number];
export const FINANCE_EXPORT_KIND_LABELS: Record<FinanceExportKind, { title: string; hint: string; file: string }> = {
  orders: { title: 'سفارش‌ها', hint: 'هر سفارش ثبت‌شده در بازه با شرکت، مبلغ‌ها، تخفیف، مالیات و وضعیت.', file: 'orders' },
  payments: { title: 'تراکنش‌ها', hint: 'هر تلاش پرداخت با درگاه، کد پیگیری بانک و نتیجه.', file: 'payments' },
  refunds: { title: 'استردادها', hint: 'هر استرداد با مبلغ، دلیل، ثبت‌کننده و کد پیگیری.', file: 'refunds' },
};
export const financeExportQuerySchema = reportBase.extend({ kind: z.enum(FINANCE_EXPORT_KINDS) }).refine(rangeOk, rangeMessage);
export type FinanceExportQuery = z.output<typeof financeExportQuerySchema>;

/** Label of a chart bucket: day of month for daily bars, Jalali month (with year when the range spans two). */
export function financeBucketLabel(key: string, bucket: 'day' | 'month', withYear: boolean): string {
  const fa = (n: number) => n.toLocaleString('fa-IR', { useGrouping: false });
  if (bucket === 'day') {
    const j = ymdToJalali(key);
    return `${fa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}`;
  }
  const [jy, jm] = key.split('-').map(Number) as [number, number];
  return withYear ? `${JALALI_MONTHS[jm - 1]} ${fa(jy % 100).padStart(2, '۰')}` : JALALI_MONTHS[jm - 1]!;
}

/** Bucket keys of a range: `YYYY-MM-DD` (Gregorian day) or `jy-jm` (Jalali month), in order. */
export function financeBuckets(from: string, to: string): { bucket: 'day' | 'month'; keys: string[] } {
  const days = ymdSpan(from, to);
  if (days <= FINANCE_REPORT_DAILY_MAX) return { bucket: 'day', keys: Array.from({ length: days }, (_, i) => addDaysYmd(from, i)) };
  const a = ymdToJalali(from);
  const b = ymdToJalali(to);
  const keys: string[] = [];
  for (let y = a.jy, m = a.jm; y < b.jy || (y === b.jy && m <= b.jm); m === 12 ? ((y += 1), (m = 1)) : (m += 1)) keys.push(`${y}-${m}`);
  return { bucket: 'month', keys };
}
/** Which bucket a Tehran day falls in. */
export function financeBucketOf(ymd: string, bucket: 'day' | 'month'): string {
  if (bucket === 'day') return ymd;
  const j = ymdToJalali(ymd);
  return `${j.jy}-${j.jm}`;
}

export interface FinanceReportTotals {
  /** Totals of orders paid in the range (by payment date). */
  grossIrr: number;
  baseIrr: number;
  discountIrr: number;
  chargesIrr: number;
  /** Successful refunds in the range of the payments that paid orders (refunds of duplicate payments excluded). */
  refundsIrr: number;
  netIrr: number;
  paidOrders: number;
  averageIrr: number;
}
export interface FinanceReportCourseRow {
  courseId: string | null;
  title: string;
  orders: number;
  grossIrr: number;
  discountIrr: number;
  refundsIrr: number;
  netIrr: number;
}
export interface FinanceReport {
  range: { from: string; to: string; days: number; bucket: 'day' | 'month'; preset: FinanceReportPreset | null };
  filters: { course: { id: string; title: string } | null; company: { id: string; name: string } | null };
  /** Courses that have orders (for the filter). */
  courses: { id: string; title: string }[];
  totals: FinanceReportTotals;
  /** Orders created in the range, by status. */
  orders: { total: number; byStatus: Record<OrderStatus, number> };
  /** Payment attempts created in the range. */
  payments: { succeeded: number; succeededIrr: number; failed: number; open: number; duplicate: number; duplicateIrr: number };
  /** All refunds created in the range (duplicate-payment refunds shown apart). */
  refunds: { succeeded: number; amountIrr: number; duplicateIrr: number; failed: number };
  series: { key: string; label: string; grossIrr: number; refundsIrr: number }[];
  byCourse: FinanceReportCourseRow[];
  /** Tax and additional charges collected, by their label at order time. */
  charges: { label: string; orders: number; amountIrr: number }[];
  discounts: { codeId: string | null; code: string; uses: number; discountIrr: number }[];
  /** Companies with the highest net amount in the range (top 10). */
  companies: { companyId: string; name: string; orders: number; netIrr: number }[];
  canExport: boolean;
}

/** One CSV cell: quoted, and a leading = + - @ (or tab/CR) neutralised so a spreadsheet never runs it as a formula. */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n']/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}
/** A CSV file Excel opens as UTF-8 (BOM) with Persian headers; lines end in CRLF. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  return '\uFEFF' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
