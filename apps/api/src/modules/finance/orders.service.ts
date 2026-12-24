import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CURRENCY,
  ORDER_TTL_HOURS,
  discountState,
  invoiceNumber,
  orderNumber,
  priceBreakdown,
  proformaNumber,
  refundNumber,
  tehranYmd,
  type BuyerSnapshot,
  type CompanyFinanceView,
  type DiscountAudience,
  type GatewayProvider,
  type OrderQuote,
  type OrderRow,
  type OrderStatus,
  type OrderView,
  type PaymentStatus,
  type PriceLine,
  type ShopCourse,
} from '@radar/contracts';
import type { DiscountCode, Invoice, Order, PaymentTransaction, Refund } from '@radar/db';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { DomainEvents } from '../../core/events.js';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CompaniesService } from '../companies/companies.service.js';
import { UserDirectoryService } from '../identity/user-directory.service.js';
import { LearningService } from '../learning/learning.service.js';
import { FinanceAdminService } from './finance-admin.service.js';
import { TestGateway, type PaymentGateway } from './gateway.js';

export interface Buyer {
  userId: string;
  ip: string | null;
  companyId: string;
  companyName: string;
  /** Lifecycle level, for discount audiences. */
  position: Exclude<DiscountAudience, 'all'>;
  /** The program whose courses are already included (participant or graduate). */
  programId: string | null;
}

export type OrderWith = Order & { payments: PaymentTransaction[]; invoice: Invoice | null; refunds: Refund[] };
export const ORDER_INCLUDE = { payments: { orderBy: { createdAt: 'desc' } }, invoice: true, refunds: { orderBy: { createdAt: 'desc' } } } as const;
const num = (v: bigint) => Number(v);
export const OPEN_PAYMENTS: PaymentStatus[] = ['pending', 'unknown'];

/**
 * Company orders, proforma and final invoices and online payments (7.1b, P-57; Finance §3–5, §10.2). Every amount is
 * calculated here from the offering, the discount code and the charges in force, then frozen on the order.
 * A payment is successful only after the server asks the gateway (verify); the browser's redirect proves nothing.
 */
@Injectable()
export class OrdersService {
  private readonly gateways: Map<GatewayProvider, PaymentGateway>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessService,
    private readonly companies: CompaniesService,
    private readonly users: UserDirectoryService,
    private readonly learning: LearningService,
    private readonly finance: FinanceAdminService,
    private readonly test: TestGateway,
    private readonly events: DomainEvents,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    this.gateways = new Map<GatewayProvider, PaymentGateway>([['test', test]]);
  }

  // ─── Who is buying ─────────────────────────────────────────────────────────

  async buyer(userId: string, ip: string | null): Promise<Buyer> {
    const [{ ctx, enrollment }, companies] = await Promise.all([this.access.context(userId, 'company'), this.companies.membershipsFor([userId])]);
    const company = companies.get(userId);
    if (!company) throw new ForbiddenException('شما عضو هیچ شرکتی نیستید.');
    const position = (ctx.lifecycle ?? 'registered') as Buyer['position'];
    const programId = enrollment && (position === 'participant' || position === 'graduated') ? enrollment.programId : null;
    return { userId, ip, companyId: company.id, companyName: company.name, position, programId };
  }

  // ─── Shop and quote ────────────────────────────────────────────────────────

  private async owned(companyId: string): Promise<Set<string>> {
    const rows = await this.prisma.client.entitlement.findMany({ where: { companyId, revokedAt: null }, select: { courseId: true } });
    return new Set(rows.flatMap((r) => (r.courseId ? [r.courseId] : [])));
  }

  private async included(b: Buyer): Promise<Set<string>> {
    return new Set(b.programId ? await this.learning.programCourseIds(b.programId) : []);
  }

  async view(b: Buyer): Promise<CompanyFinanceView> {
    await this.expireDue(b.companyId);
    const [offerings, owned, included, orders, gateway] = await Promise.all([
      this.prisma.client.offering.findMany({ where: { kind: 'course', status: 'on_sale', priceIrr: { not: null } } }),
      this.owned(b.companyId),
      this.included(b),
      this.prisma.client.order.findMany({ where: { companyId: b.companyId }, orderBy: { createdAt: 'desc' }, include: { invoice: true } }),
      this.finance.gateway(),
    ]);
    const cards = new Map((await this.learning.courseCards([...new Set([...offerings.map((o) => o.courseId!), ...owned])])).map((c) => [c.id, c]));
    const awaiting = new Map(orders.filter((o) => o.status === 'awaiting_payment' && o.courseId).map((o) => [o.courseId!, o.id]));
    const shop: ShopCourse[] = [];
    const seen = new Set<string>();
    for (const o of offerings) {
      const c = cards.get(o.courseId!);
      if (!c || c.status !== 'published') continue;
      seen.add(c.id);
      const state = owned.has(c.id) ? 'owned' : included.has(c.id) ? 'included' : awaiting.has(c.id) ? 'awaiting_payment' : 'available';
      shop.push({ courseId: c.id, title: c.title, summary: c.summary, ...(c.coverImageUrl ? { coverImageUrl: c.coverImageUrl } : {}), lessons: c.lessons, minutes: c.minutes, priceIrr: num(o.priceIrr!), state, orderId: awaiting.get(c.id) ?? null });
    }
    // Courses bought earlier stay listed even when no longer on sale.
    for (const id of owned) {
      const c = cards.get(id);
      if (!c || seen.has(id)) continue;
      const paid = orders.find((o) => o.courseId === id && o.status === 'paid');
      shop.push({ courseId: id, title: c.title, summary: c.summary, ...(c.coverImageUrl ? { coverImageUrl: c.coverImageUrl } : {}), lessons: c.lessons, minutes: c.minutes, priceIrr: paid ? num(paid.totalIrr) : 0, state: 'owned', orderId: null });
    }
    return {
      companyName: b.companyName,
      courses: shop,
      orders: orders.map((o) => this.row(o)),
      gatewayReady: this.gatewayReady(gateway.value),
    };
  }

  private row(o: Order & { invoice: Invoice | null }): OrderRow {
    return { id: o.id, number: orderNumber(o.seq), title: o.title, totalIrr: num(o.totalIrr), status: o.status as OrderStatus, createdAt: o.createdAt.toISOString(), paidAt: o.paidAt?.toISOString() ?? null, invoiceNumber: o.invoice ? invoiceNumber(o.invoice.seq) : null };
  }

  /** The course on sale for this buyer, or why it cannot be bought. */
  private async sellable(b: Buyer, courseId: string) {
    const offering = await this.prisma.client.offering.findUnique({ where: { courseId } });
    const course = (await this.learning.courseCards([courseId]))[0];
    if (!offering || offering.status !== 'on_sale' || offering.priceIrr === null || !course || course.status !== 'published') throw new NotFoundException({ message: 'این دوره برای فروش نیست.' });
    if ((await this.owned(b.companyId)).has(courseId)) throw new ConflictException({ message: 'شرکت شما این دوره را قبلاً خریده است.' });
    if ((await this.included(b)).has(courseId)) throw new ConflictException({ message: 'این دوره جزو برنامه‌ی شماست و هزینه‌ای ندارد؛ از «برنامه و آموزش» آن را ببینید.' });
    return { offering, course };
  }

  /** Server-side discount check (Finance §6): returns the code or the reason it does not apply. */
  private async discountFor(b: Buyer, code: string, courseId: string): Promise<{ code: DiscountCode | null; message: string | null }> {
    if (!code) return { code: null, message: null };
    const c = await this.prisma.client.discountCode.findUnique({ where: { code } });
    if (!c) return { code: null, message: 'این کد تخفیف وجود ندارد.' };
    const used = await this.prisma.client.order.count({ where: { discountCodeId: c.id, status: { in: ['paid', 'partially_refunded', 'refunded'] } } });
    const state = discountState({ active: c.active, validFrom: c.validFrom?.toISOString().slice(0, 10) ?? null, validTo: c.validTo?.toISOString().slice(0, 10) ?? null, maxUses: c.maxUses, used }, tehranYmd(new Date()));
    if (state === 'inactive' || state === 'expired') return { code: null, message: 'این کد تخفیف دیگر معتبر نیست.' };
    if (state === 'scheduled') return { code: null, message: 'اعتبار این کد تخفیف هنوز شروع نشده است.' };
    if (state === 'used_up') return { code: null, message: 'ظرفیت استفاده از این کد تمام شده است.' };
    if (c.companyId && c.companyId !== b.companyId) return { code: null, message: 'این کد تخفیف برای شرکت شما نیست.' };
    if (c.audience !== 'all' && c.audience !== b.position) return { code: null, message: 'این کد تخفیف برای گروه دیگری از شرکت‌هاست.' };
    if (c.courseIds.length && !c.courseIds.includes(courseId)) return { code: null, message: 'این کد تخفیف برای این دوره نیست.' };
    if (c.oncePerCompany && (await this.prisma.client.order.count({ where: { discountCodeId: c.id, companyId: b.companyId, status: { in: ['paid', 'partially_refunded', 'refunded'] } } }))) {
      return { code: null, message: 'شرکت شما قبلاً از این کد استفاده کرده است.' };
    }
    return { code: c, message: null };
  }

  private async price(b: Buyer, courseId: string, code: string) {
    const { offering, course } = await this.sellable(b, courseId);
    const [d, charges] = await Promise.all([this.discountFor(b, code, courseId), this.finance.charges()]);
    const breakdown = priceBreakdown(num(offering.priceIrr!), d.code ? { kind: d.code.kind as 'percent' | 'fixed', percentBp: d.code.percentBp, amountIrr: d.code.amountIrr === null ? null : num(d.code.amountIrr), maxDiscountIrr: d.code.maxDiscountIrr === null ? null : num(d.code.maxDiscountIrr) } : null, charges.value);
    return { offering, course, discount: d, breakdown };
  }

  async quote(b: Buyer, input: { courseId: string; code: string }): Promise<OrderQuote> {
    const p = await this.price(b, input.courseId, input.code);
    return {
      courseId: p.course.id,
      title: p.course.title,
      breakdown: p.breakdown,
      discount: input.code ? { code: input.code, applied: !!p.discount.code, message: p.discount.message } : null,
      currency: CURRENCY,
    };
  }

  // ─── Orders ────────────────────────────────────────────────────────────────

  async create(b: Buyer, input: { courseId: string; code: string }): Promise<OrderView> {
    await this.expireDue(b.companyId);
    // One open order per course: ordering again returns it instead of a duplicate (Finance §3).
    const open = await this.prisma.client.order.findFirst({ where: { companyId: b.companyId, courseId: input.courseId, status: 'awaiting_payment' } });
    if (open) return this.detail(b, open.id);
    const p = await this.price(b, input.courseId, input.code);
    if (input.code && !p.discount.code) throw new BadRequestException({ message: p.discount.message, fields: { code: p.discount.message } });
    const billing = await this.companies.billing(b.companyId);
    const buyer: BuyerSnapshot = billing ?? { companyName: b.companyName, nationalId: null, registrationNo: null, city: null, contactPhone: null };
    const chargesIrr = p.breakdown.charges.reduce((s, c) => s + c.amountIrr, 0);
    const free = p.breakdown.totalIrr === 0;
    const order = await this.prisma.client.$transaction(async (tx) => {
      const o = await tx.order.create({
        data: {
          companyId: b.companyId,
          createdById: b.userId,
          offeringId: p.offering.id,
          kind: 'course',
          courseId: p.course.id,
          title: p.course.title,
          buyer: buyer as object,
          baseIrr: BigInt(p.breakdown.baseIrr),
          discountCodeId: p.discount.code?.id ?? null,
          discountCode: p.discount.code?.code ?? null,
          discountIrr: BigInt(p.breakdown.discountIrr),
          charges: p.breakdown.charges as unknown as object,
          chargesIrr: BigInt(chargesIrr),
          totalIrr: BigInt(p.breakdown.totalIrr),
          status: free ? 'paid' : 'awaiting_payment',
          paidAt: free ? new Date() : null,
          expiresAt: new Date(Date.now() + ORDER_TTL_HOURS * 3_600_000),
        },
      });
      // Nothing to pay (a full discount): settled without a gateway, so no manual payment is ever recorded.
      if (free) await this.settle(tx, o);
      return o;
    });
    await this.audit.record({ actorId: b.userId, action: 'order.created', entityType: 'order', entityId: order.id, ip: b.ip, data: { number: orderNumber(order.seq), companyId: b.companyId, course: p.course.title, total: p.breakdown.totalIrr, code: p.discount.code?.code ?? null } });
    if (free) await this.audit.record({ actorId: b.userId, action: 'order.paid', entityType: 'order', entityId: order.id, ip: b.ip, data: { number: orderNumber(order.seq), total: 0, payment: null } });
    return this.detail(b, order.id);
  }

  /** Marks the order paid: final invoice and the entitlement, in the caller's transaction. */
  private async settle(tx: Parameters<Parameters<PrismaService['client']['$transaction']>[0]>[0], o: Order) {
    await tx.invoice.create({ data: { orderId: o.id } });
    await tx.entitlement.create({ data: { companyId: o.companyId, offeringId: o.offeringId, courseId: o.courseId, orderId: o.id } });
  }

  private async own(b: Buyer, id: string): Promise<OrderWith> {
    const o = await this.prisma.client.order.findUnique({ where: { id }, include: ORDER_INCLUDE });
    if (!o || o.companyId !== b.companyId) throw new NotFoundException({ message: 'سفارش پیدا نشد.' });
    return o;
  }

  /** Unpaid orders past their time lapse, unless a payment is still being confirmed. */
  private async expireDue(companyId: string) {
    await this.prisma.client.order.updateMany({
      where: { companyId, status: 'awaiting_payment', expiresAt: { lt: new Date() }, payments: { none: { status: { in: OPEN_PAYMENTS } } } },
      data: { status: 'expired', version: { increment: 1 } },
    });
  }

  private gatewayReady(g: { enabled: boolean; provider: GatewayProvider }) {
    return g.enabled && this.gateways.has(g.provider) && (g.provider !== 'test' || this.config.payments.testGatewayAllowed);
  }

  async detail(b: Buyer, id: string): Promise<OrderView> {
    await this.expireDue(b.companyId);
    const o = await this.own(b, id);
    const [gateway, base] = await Promise.all([this.finance.gateway(), this.base(o)]);
    const ready = this.gatewayReady(gateway.value);
    const awaiting = o.status === 'awaiting_payment';
    const confirming = o.payments.some((p) => OPEN_PAYMENTS.includes(p.status as PaymentStatus));
    return {
      ...base,
      payments: o.payments.map((p) => this.paymentView(p)),
      canPay: awaiting && ready,
      canCancel: awaiting && !confirming,
      payBlocked: awaiting && !ready ? 'پرداخت آنلاین موقتاً در دسترس نیست. سفارش و پیش‌فاکتور محفوظ است؛ کمی بعد دوباره سر بزنید.' : null,
    };
  }

  /** What the company and finance both see of an order (finance adds payments' internals and refund reasons). */
  async base(o: OrderWith): Promise<Omit<OrderView, 'payments' | 'canPay' | 'canCancel' | 'payBlocked'>> {
    const names = await this.users.basics([o.createdById]);
    return {
      id: o.id,
      refunds: o.refunds.filter((r) => r.status === 'succeeded').map((r) => ({ number: refundNumber(r.seq), amountIrr: num(r.amountIrr), createdAt: r.createdAt.toISOString(), referenceId: r.referenceId })),
      number: orderNumber(o.seq),
      proformaNumber: proformaNumber(o.seq),
      invoiceNumber: o.invoice ? invoiceNumber(o.invoice.seq) : null,
      title: o.title,
      courseId: o.courseId,
      buyer: o.buyer as unknown as BuyerSnapshot,
      breakdown: { baseIrr: num(o.baseIrr), discountIrr: num(o.discountIrr), charges: o.charges as unknown as PriceLine[], totalIrr: num(o.totalIrr) },
      discountCode: o.discountCode,
      currency: CURRENCY,
      status: o.status as OrderStatus,
      createdAt: o.createdAt.toISOString(),
      createdByName: names.get(o.createdById)?.fullName ?? 'عضو شرکت',
      expiresAt: o.expiresAt.toISOString(),
      paidAt: o.paidAt?.toISOString() ?? null,
      invoiceIssuedAt: o.invoice?.issuedAt.toISOString() ?? null,
      version: o.version,
    };
  }

  paymentView(p: PaymentTransaction): OrderView['payments'][number] {
    return {
      id: p.id,
      provider: p.provider as GatewayProvider,
      amountIrr: num(p.amountIrr),
      status: p.status as PaymentStatus,
      referenceId: p.referenceId,
      message: p.message,
      createdAt: p.createdAt.toISOString(),
      verifiedAt: p.verifiedAt?.toISOString() ?? null,
      canVerify: OPEN_PAYMENTS.includes(p.status as PaymentStatus) && !!p.authority,
    };
  }

  /** The adapter of a provider (refunds go back through the gateway that took the money). */
  gateway(provider: string): PaymentGateway | undefined {
    return this.gateways.get(provider as GatewayProvider);
  }

  async cancel(b: Buyer, id: string, version: number): Promise<OrderView> {
    const o = await this.own(b, id);
    if (o.version !== version) throw new ConflictException({ message: 'وضعیت این سفارش تغییر کرده است. صفحه را دوباره باز کنید.' });
    if (o.status !== 'awaiting_payment') throw new BadRequestException({ message: 'فقط سفارش در انتظار پرداخت لغو می‌شود.' });
    if (o.payments.some((p) => OPEN_PAYMENTS.includes(p.status as PaymentStatus))) throw new BadRequestException({ message: 'یک پرداخت هنوز در حال تأیید است؛ تا روشن شدن نتیجه، سفارش لغو نمی‌شود.' });
    const n = await this.prisma.client.order.updateMany({ where: { id, version, status: 'awaiting_payment' }, data: { status: 'cancelled', cancelledAt: new Date(), cancelledById: b.userId, version: { increment: 1 } } });
    if (!n.count) throw new ConflictException({ message: 'وضعیت این سفارش تغییر کرده است. صفحه را دوباره باز کنید.' });
    await this.audit.record({ actorId: b.userId, action: 'order.cancelled', entityType: 'order', entityId: id, ip: b.ip, data: { number: orderNumber(o.seq) } });
    return this.detail(b, id);
  }

  // ─── Payments ──────────────────────────────────────────────────────────────

  async pay(b: Buyer, id: string, idempotencyKey: string): Promise<{ redirectUrl: string; paymentId: string }> {
    await this.expireDue(b.companyId);
    const known = await this.prisma.client.paymentTransaction.findUnique({ where: { idempotencyKey } });
    if (known) {
      if (known.orderId !== id) throw new ConflictException({ message: 'این درخواست پرداخت تکراری است.' });
      if (known.status === 'pending' && known.authority) return { redirectUrl: this.redirectOf(known.provider as GatewayProvider, known.authority), paymentId: known.id };
      throw new ConflictException({ message: 'این تلاش پرداخت قبلاً انجام شده است. صفحه را دوباره باز کنید.' });
    }
    const o = await this.own(b, id);
    if (o.status !== 'awaiting_payment') throw new BadRequestException({ message: o.status === 'expired' ? 'مهلت این سفارش تمام شده است؛ دوباره سفارش دهید.' : 'این سفارش در انتظار پرداخت نیست.' });
    const g = (await this.finance.gateway()).value;
    const gateway = this.gateways.get(g.provider);
    if (!this.gatewayReady(g) || !gateway) throw new BadRequestException({ message: 'پرداخت آنلاین موقتاً در دسترس نیست.' });
    const tx = await this.prisma.client.paymentTransaction.create({ data: { orderId: o.id, provider: g.provider, amountIrr: o.totalIrr, idempotencyKey, createdById: b.userId } });
    try {
      const r = await gateway.request({ amountIrr: o.totalIrr, callbackUrl: this.callbackUrl(g.provider), description: `${orderNumber(o.seq)} ${o.title}` });
      await this.prisma.client.paymentTransaction.update({ where: { id: tx.id }, data: { authority: r.authority } });
      await this.audit.record({ actorId: b.userId, action: 'payment.started', entityType: 'order', entityId: o.id, ip: b.ip, data: { number: orderNumber(o.seq), paymentId: tx.id, provider: g.provider, amount: num(o.totalIrr) } });
      return { redirectUrl: r.redirectUrl, paymentId: tx.id };
    } catch {
      await this.prisma.client.paymentTransaction.update({ where: { id: tx.id }, data: { status: 'failed', message: 'اتصال به درگاه برقرار نشد.', verifiedAt: new Date() } });
      throw new BadRequestException({ message: 'اتصال به درگاه برقرار نشد. کمی بعد دوباره تلاش کنید.' });
    }
  }

  private callbackUrl(provider: GatewayProvider) {
    return `${this.config.webOrigin}/api/payments/callback/${provider}`;
  }

  private redirectOf(provider: GatewayProvider, authority: string) {
    return provider === 'test' ? `/pay/test/${authority}` : '';
  }

  /**
   * The gateway's answer for one attempt, verified server-side and applied once (Finance §4, §11). Safe to call
   * again (callback repeated, delayed answer, manual re-check): a settled attempt is never processed twice.
   */
  async finalize(provider: GatewayProvider, authority: string): Promise<{ orderId: string; paymentId: string } | null> {
    const tx = await this.prisma.client.paymentTransaction.findUnique({ where: { authority }, include: { order: true } });
    const gateway = this.gateways.get(provider);
    if (!tx || tx.provider !== provider || !gateway) return null;
    if (!OPEN_PAYMENTS.includes(tx.status as PaymentStatus)) return { orderId: tx.orderId, paymentId: tx.id };
    const v = await gateway.verify({ authority, amountIrr: tx.amountIrr });
    if (v.status === 'unknown') {
      await this.prisma.client.paymentTransaction.updateMany({ where: { id: tx.id, status: { in: OPEN_PAYMENTS } }, data: { status: 'unknown', message: v.message } });
      return { orderId: tx.orderId, paymentId: tx.id };
    }
    let paidNow = false;
    let duplicate = false;
    await this.prisma.client.$transaction(async (db) => {
      const n = await db.paymentTransaction.updateMany({ where: { id: tx.id, status: { in: OPEN_PAYMENTS } }, data: { status: v.status, referenceId: v.referenceId, message: v.message, verifiedAt: new Date() } });
      if (!n.count || v.status !== 'succeeded') return;
      const o = await db.order.findUniqueOrThrow({ where: { id: tx.orderId } });
      if (o.status === 'paid' || o.status === 'partially_refunded' || o.status === 'refunded') {
        // Money arrived twice for one order: kept and flagged for a refund (7.1c), never silently dropped.
        duplicate = true;
        await db.paymentTransaction.update({ where: { id: tx.id }, data: { duplicate: true, message: 'پرداخت تکراری برای سفارشی که قبلاً پرداخت شده بود؛ باید مسترد شود.' } });
        return;
      }
      // The bank took the money, so the order is paid even if it lapsed or was cancelled meanwhile.
      await db.order.update({ where: { id: o.id }, data: { status: 'paid', paidAt: new Date(), version: { increment: 1 } } });
      await this.settle(db, o);
      paidNow = true;
    });
    const data = { number: orderNumber(tx.order.seq), paymentId: tx.id, status: v.status, referenceId: v.referenceId };
    await this.audit.record({ actorId: tx.createdById, action: v.status === 'succeeded' ? 'payment.verified' : `payment.${v.status}`, entityType: 'order', entityId: tx.orderId, ip: null, data: duplicate ? { ...data, duplicate } : data });
    if (paidNow) {
      await this.audit.record({ actorId: tx.createdById, action: 'order.paid', entityType: 'order', entityId: tx.orderId, ip: null, data: { number: orderNumber(tx.order.seq), total: num(tx.amountIrr), paymentId: tx.id } });
      // The gateway confirmed it, so everyone in the company hears, the buyer included.
      await this.events.publish({ type: 'order.paid', actorId: null, audience: { companyIds: [tx.order.companyId] }, ref: { kind: 'order', id: tx.orderId, companyId: tx.order.companyId }, subject: orderNumber(tx.order.seq) });
    }
    return { orderId: tx.orderId, paymentId: tx.id };
  }

  /** «Check again» for an attempt whose result is not known yet. */
  async recheck(b: Buyer, orderId: string, paymentId: string): Promise<OrderView> {
    const o = await this.own(b, orderId);
    const p = o.payments.find((x) => x.id === paymentId);
    if (!p || !p.authority) throw new NotFoundException({ message: 'این پرداخت پیدا نشد.' });
    await this.finalize(p.provider as GatewayProvider, p.authority);
    return this.detail(b, orderId);
  }

  // ─── The test gateway's own pages (no real money) ──────────────────────────

  async testBank(authority: string) {
    if (!this.config.payments.testGatewayAllowed) throw new NotFoundException({ message: 'درگاه آزمایشی در این سرور فعال نیست.' });
    const bank = await this.test.bankPage(authority);
    if (!bank) throw new NotFoundException({ message: 'این پرداخت پیدا نشد.' });
    const tx = await this.prisma.client.paymentTransaction.findUnique({ where: { authority }, include: { order: { select: { seq: true, title: true } } } });
    return { authority, amountIrr: num(bank.amountIrr), status: bank.status, description: tx ? `${orderNumber(tx.order.seq)} · ${tx.order.title}` : '', callbackUrl: `/api/payments/callback/test?authority=${authority}` };
  }

  async testSettle(authority: string, outcome: 'paid' | 'cancelled') {
    if (!this.config.payments.testGatewayAllowed) throw new NotFoundException({ message: 'درگاه آزمایشی در این سرور فعال نیست.' });
    const bank = await this.test.settle(authority, outcome);
    if (!bank) throw new NotFoundException({ message: 'این پرداخت پیدا نشد.' });
    return { status: bank.status, callbackUrl: `/api/payments/callback/test?authority=${authority}` };
  }

  /** Where the browser lands after the gateway: the order page, with the attempt to highlight. */
  resultUrl(r: { orderId: string; paymentId: string } | null) {
    return r ? `${this.config.webOrigin}/workspace/company/finance/orders/${r.orderId}?payment=${r.paymentId}` : `${this.config.webOrigin}/workspace/company/finance`;
  }
}
