import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  ADMIN_ARTICLES_PAGE_SIZE,
  ADMIN_MESSAGES_PAGE_SIZE,
  CONTENT_BLOCK_KEYS,
  CONTENT_STATUSES,
  MESSAGE_STATUSES,
  brandProblems,
  type AdminArticle,
  type AdminArticlePage,
  type AdminArticleRow,
  type AdminFaqItem,
  type AdminMessage,
  type AdminMessagePage,
  type AdminResource,
  type ArticleInput,
  type ArticleType,
  type BrandInput,
  type BrandFontWeight,
  type BrandLogoSlot,
  type BrandSettingsView,
  type ContactTopic,
  type ContentBlockDetail,
  type ContentBlockKey,
  type ContentBlockRow,
  type ContentStatus,
  type MessageStatus,
  type ResourceKind,
  type articleQuerySchema,
  type contactMessageSchema,
  type faqInputSchema,
  type messageQuerySchema,
  type resourceInputSchema,
} from '@radar/contracts';
import type { Prisma } from '@radar/db';
import type { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../core/config.js';
import { PrismaService } from '../../core/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { FEATURED_OWNER, FilesService } from '../files/files.service.js';
import { ARTICLE_IMAGE_PURPOSE, validateFeaturedImage } from '../files/featured-images.module.js';
import { BrandingService } from '../branding/branding.module.js';
import { UserDirectoryService } from '../identity/user-directory.service.js';
import { CmsService } from './cms.service.js';

export interface Actor {
  id: string;
  ip: string | null;
}
const STALE = 'این مورد در این فاصله ویرایش شده است. صفحه را دوباره باز کنید.';
const stale = () => new ConflictException({ statusCode: 409, message: STALE, code: 'stale' });
type Person = { id: string; fullName: string };

/**
 * Admin › Website & Content (Admin spec §7). Reading needs content.view (the nav guard), every
 * change content.manage, the visual identity content.brand. Every change is audited; page blocks
 * keep every version (CmsService.saveBlock).
 */
@Injectable()
export class ContentAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly users: UserDirectoryService,
    private readonly cms: CmsService,
    private readonly files: FilesService,
    private readonly branding: BrandingService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private async manage(actor: Actor, permission: 'content.manage' | 'content.brand' = 'content.manage') {
    if (!(await this.access.can(actor.id, permission))) {
      throw new ForbiddenException(permission === 'content.brand' ? 'اجازه‌ی تغییر هویت بصری را ندارید.' : 'اجازه‌ی ویرایش محتوای سایت را ندارید.');
    }
  }

  private async people(ids: (string | null | undefined)[]): Promise<Map<string, Person>> {
    const m = await this.users.basics(ids.filter((x): x is string => !!x));
    return new Map([...m].map(([k, v]) => [k, { id: v.id, fullName: v.fullName }]));
  }

  // ── Page blocks ─────────────────────────────────────────────────────────────
  async blocks(): Promise<ContentBlockRow[]> {
    const rows = await this.prisma.client.contentBlock.findMany({ select: { key: true, version: true, updatedAt: true, updatedBy: true } });
    const people = await this.people(rows.map((r) => r.updatedBy));
    return CONTENT_BLOCK_KEYS.map((key) => {
      const r = rows.find((x) => x.key === key);
      return { key, version: r?.version ?? 0, updatedAt: r?.updatedAt.toISOString() ?? null, updatedBy: r?.updatedBy ? (people.get(r.updatedBy) ?? null) : null };
    });
  }

  async block(key: ContentBlockKey, version?: number): Promise<ContentBlockDetail> {
    const [current, row, versions] = await Promise.all([
      this.cms.block(key),
      this.prisma.client.contentBlock.findUnique({ where: { key } }),
      this.prisma.client.contentBlockVersion.findMany({ where: { key }, orderBy: { version: 'desc' }, take: 50, select: { version: true, createdAt: true, createdBy: true } }),
    ]);
    let content: unknown = current.content;
    if (version !== undefined && version !== current.version) {
      const old = await this.prisma.client.contentBlockVersion.findUnique({ where: { key_version: { key, version } } });
      if (!old) throw new NotFoundException('این نسخه پیدا نشد.');
      content = old.data;
    }
    const people = await this.people([row?.updatedBy, ...versions.map((v) => v.createdBy)]);
    return {
      key,
      version: current.version,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      updatedBy: row?.updatedBy ? (people.get(row.updatedBy) ?? null) : null,
      content,
      versions: versions.map((v) => ({ version: v.version, createdAt: v.createdAt.toISOString(), createdBy: v.createdBy ? (people.get(v.createdBy) ?? null) : null })),
    };
  }

  // ── News & Blog ─────────────────────────────────────────────────────────────
  private articleRow(a: { id: string; type: string; title: string; slug: string; status: string; publishedAt: Date | null; featured: boolean; tags: string[]; updatedAt: Date }): AdminArticleRow {
    return { id: a.id, type: a.type as ArticleType, title: a.title, slug: a.slug, status: a.status as ContentStatus, publishedAt: a.publishedAt?.toISOString() ?? null, featured: a.featured, tags: a.tags, updatedAt: a.updatedAt.toISOString() };
  }

  async articles(q: z.output<typeof articleQuerySchema>, now = new Date()): Promise<AdminArticlePage> {
    const base: Prisma.ArticleWhereInput = {};
    if (q.type !== 'all') base.type = q.type;
    if (q.q) base.OR = [{ title: { contains: q.q, mode: 'insensitive' } }, { slug: { contains: q.q.toLowerCase() } }, { tags: { has: q.q } }];
    const byStatus = (s: string): Prisma.ArticleWhereInput =>
      s === 'scheduled' ? { status: 'published', publishedAt: { gt: now } } : s === 'published' ? { status: 'published', publishedAt: { lte: now } } : s === 'all' ? {} : { status: s as ContentStatus };
    const where = { ...base, ...byStatus(q.status) };
    const keys = [...CONTENT_STATUSES, 'scheduled', 'all'] as const;
    const [rows, total, ...counts] = await Promise.all([
      this.prisma.client.article.findMany({ where, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], skip: (q.page - 1) * ADMIN_ARTICLES_PAGE_SIZE, take: ADMIN_ARTICLES_PAGE_SIZE }),
      this.prisma.client.article.count({ where }),
      ...keys.map((k) => this.prisma.client.article.count({ where: { ...base, ...byStatus(k) } })),
    ]);
    return {
      items: rows.map((r) => this.articleRow(r)),
      total,
      page: q.page,
      pageSize: ADMIN_ARTICLES_PAGE_SIZE,
      counts: Object.fromEntries(keys.map((k, i) => [k, counts[i]!])) as AdminArticlePage['counts'],
    };
  }

  async article(id: string): Promise<AdminArticle> {
    const a = await this.prisma.client.article.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('این مطلب پیدا نشد.');
    return { ...this.articleRow(a), ...(a.coverFileId ? { coverFileId: a.coverFileId } : {}), excerpt: a.excerpt, body: a.body, createdAt: a.createdAt.toISOString() };
  }

  private articleData(input: ArticleInput) {
    return {
      type: input.type,
      title: input.title,
      slug: input.slug,
      excerpt: input.excerpt,
      ...(input.coverFileId !== undefined ? { coverFileId: input.coverFileId } : {}),
      body: input.body,
      tags: [...new Set(input.tags)],
      featured: input.featured,
      status: input.status,
      publishedAt: input.publishedAt ? new Date(input.publishedAt) : null,
    };
  }

  private async slugFree(slug: string, except?: string) {
    const other = await this.prisma.client.article.findUnique({ where: { slug }, select: { id: true } });
    if (other && other.id !== except) throw new BadRequestException({ message: 'این نشانی برای مطلب دیگری استفاده شده است.', fields: { slug: 'این نشانی برای مطلب دیگری استفاده شده است.' } });
  }

  /** Slug identifies a single item. A retry is never an implicit update. */
  async publishFromApi(
    actor: Actor & { source: 'automation' | 'import' },
    input: ArticleInput,
    cover?: { name: string; base64: string },
    expectedUpdatedAt?: string,
  ) {
    await this.manage(actor);
    const db = this.prisma.client;
    const before = await db.article.findUnique({ where: { slug: input.slug } });
    const conflict = () => new ConflictException('نشانی تکراری است یا نسخه‌ی مطلب تغییر کرده است.');
    if (expectedUpdatedAt === undefined) {
      if (before) throw conflict();
    } else {
      if (!before || before.updatedAt.toISOString() !== new Date(expectedUpdatedAt).toISOString()) throw conflict();
      // Automation may not take over a manually created article, even with its timestamp.
      if (actor.source === 'automation' && !(await db.auditLog.findFirst({ where: {
        actorId: actor.id, action: 'article.created', entityType: 'article', entityId: before.id,
        data: { path: ['source'], equals: 'automation' },
      } }))) throw new ForbiddenException();
    }

    let coverFileId: string | undefined;
    if (cover) {
      const body = Buffer.from(cover.base64, 'base64');
      if (body.length > 512 * 1024 || body.toString('base64') !== cover.base64) {
        throw new BadRequestException('تصویر معتبر نیست یا بیش از ۵۱۲ کیلوبایت است.');
      }
      const file = await this.files.store({
        owner: FEATURED_OWNER, purpose: ARTICLE_IMAGE_PURPOSE, name: cover.name, body,
        kinds: ['image'], maxMb: 0.5, actorId: actor.id,
      });
      coverFileId = file.id;
    }

    try {
      return await db.$transaction(async (tx) => {
        const data = { ...this.articleData(input), ...(coverFileId ? { coverFileId } : {}), updatedBy: actor.id };
        const item = before
          ? await tx.article.update({ where: { id: before.id, updatedAt: before.updatedAt }, data })
          : await tx.article.create({ data });
        await tx.auditLog.create({ data: {
          actorId: actor.id, ip: actor.ip, action: before ? 'article.updated' : 'article.created',
          entityType: 'article', entityId: item.id,
          data: { source: actor.source, title: item.title, slug: item.slug, status: item.status,
            coverFileId: item.coverFileId, publishedAt: item.publishedAt?.toISOString() ?? null },
        } });
        return { id: item.id, slug: item.slug, status: item.status, publishedAt: item.publishedAt,
          updatedAt: item.updatedAt, coverFileId: item.coverFileId };
      });
    } catch (error) {
      // Only remove this request's new upload if a failed/ambiguous commit did not reference it.
      if (coverFileId && !(await db.article.count({ where: { coverFileId } }))) {
        await this.files.remove(FEATURED_OWNER, coverFileId);
      }
      if (error instanceof Error && 'code' in error && (error.code === 'P2002' || error.code === 'P2025')) throw conflict();
      throw error;
    }
  }

  async createArticle(actor: Actor, input: ArticleInput): Promise<AdminArticle> {
    await this.manage(actor);
    await this.slugFree(input.slug);
    await validateFeaturedImage(this.prisma, input.coverFileId, ARTICLE_IMAGE_PURPOSE);
    const a = await this.prisma.client.article.create({ data: { ...this.articleData(input), updatedBy: actor.id } });
    await this.audit.record({ actorId: actor.id, action: 'article.created', entityType: 'article', entityId: a.id, ip: actor.ip, data: { title: a.title, status: a.status, ...(a.coverFileId ? { coverFileId: a.coverFileId } : {}) } });
    return this.article(a.id);
  }

  async updateArticle(actor: Actor, id: string, input: ArticleInput, expectedUpdatedAt: string): Promise<AdminArticle> {
    await this.manage(actor);
    const before = await this.article(id);
    await this.slugFree(input.slug, id);
    await validateFeaturedImage(this.prisma, input.coverFileId, ARTICLE_IMAGE_PURPOSE);
    const { count } = await this.prisma.client.article.updateMany({ where: { id, updatedAt: new Date(expectedUpdatedAt) }, data: { ...this.articleData(input), updatedBy: actor.id } });
    if (count === 0) throw stale();
    const after = await this.article(id);
    const changed = (['type', 'title', 'slug', 'excerpt', 'body', 'status', 'publishedAt', 'featured', 'tags', 'coverFileId'] as const).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    // The body itself is not copied into the log (it can be long); the log says it changed.
    const pick = (a: AdminArticle) => Object.fromEntries(changed.filter((k) => k !== 'body').map((k) => [k, a[k]]));
    await this.audit.record({ actorId: actor.id, action: before.status !== after.status ? `article.${after.status}` : 'article.updated', entityType: 'article', entityId: id, ip: actor.ip, data: { changed, before: pick(before), after: pick(after) } });
    return after;
  }

  // ── Resources ───────────────────────────────────────────────────────────────
  private resourceRow(r: { id: string; title: string; summary: string; kind: string; href: string; status: string; sortOrder: number; publishedAt: Date | null; updatedAt: Date }): AdminResource {
    return { id: r.id, title: r.title, summary: r.summary, kind: r.kind as ResourceKind, href: r.href, status: r.status as ContentStatus, sortOrder: r.sortOrder, publishedAt: r.publishedAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString() };
  }

  async resources(): Promise<AdminResource[]> {
    const rows = await this.prisma.client.publicResource.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: 500 });
    return rows.map((r) => this.resourceRow(r));
  }

  async saveResource(actor: Actor, id: string | null, input: z.output<typeof resourceInputSchema>, expectedUpdatedAt?: string): Promise<AdminResource> {
    await this.manage(actor);
    if (!id) {
      const last = await this.prisma.client.publicResource.aggregate({ _max: { sortOrder: true } });
      const r = await this.prisma.client.publicResource.create({ data: { ...input, sortOrder: (last._max.sortOrder ?? 0) + 1, publishedAt: input.status === 'published' ? new Date() : null } });
      await this.audit.record({ actorId: actor.id, action: 'resource.created', entityType: 'resource', entityId: r.id, ip: actor.ip, data: { title: r.title, status: r.status } });
      return this.resourceRow(r);
    }
    const before = await this.prisma.client.publicResource.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('این منبع پیدا نشد.');
    if (!expectedUpdatedAt) throw new BadRequestException('نسخه‌ی مورد ویرایش مشخص نیست.');
    const publishedAt = input.status === 'published' ? (before.publishedAt ?? new Date()) : before.publishedAt;
    const { count } = await this.prisma.client.publicResource.updateMany({ where: { id, updatedAt: new Date(expectedUpdatedAt) }, data: { ...input, publishedAt } });
    if (count === 0) throw stale();
    const after = (await this.prisma.client.publicResource.findUnique({ where: { id } }))!;
    await this.audit.record({ actorId: actor.id, action: 'resource.updated', entityType: 'resource', entityId: id, ip: actor.ip, data: { before: { title: before.title, status: before.status, href: before.href }, after: { title: after.title, status: after.status, href: after.href } } });
    return this.resourceRow(after);
  }

  // ── FAQ ─────────────────────────────────────────────────────────────────────
  private faqRow(f: { id: string; question: string; answer: string; category: string | null; published: boolean; showOnHome: boolean; sortOrder: number; updatedAt: Date }): AdminFaqItem {
    return { id: f.id, question: f.question, answer: f.answer, category: f.category, published: f.published, showOnHome: f.showOnHome, sortOrder: f.sortOrder, updatedAt: f.updatedAt.toISOString() };
  }

  async faq(): Promise<AdminFaqItem[]> {
    const rows = await this.prisma.client.faqItem.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], take: 500 });
    return rows.map((f) => this.faqRow(f));
  }

  async saveFaq(actor: Actor, id: string | null, input: z.output<typeof faqInputSchema>, expectedUpdatedAt?: string): Promise<AdminFaqItem> {
    await this.manage(actor);
    if (!id) {
      const last = await this.prisma.client.faqItem.aggregate({ _max: { sortOrder: true } });
      const f = await this.prisma.client.faqItem.create({ data: { ...input, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
      await this.audit.record({ actorId: actor.id, action: 'faq.created', entityType: 'faq', entityId: f.id, ip: actor.ip, data: { question: f.question, published: f.published } });
      return this.faqRow(f);
    }
    const before = await this.prisma.client.faqItem.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('این پرسش پیدا نشد.');
    if (!expectedUpdatedAt) throw new BadRequestException('نسخه‌ی مورد ویرایش مشخص نیست.');
    const { count } = await this.prisma.client.faqItem.updateMany({ where: { id, updatedAt: new Date(expectedUpdatedAt) }, data: input });
    if (count === 0) throw stale();
    const after = (await this.prisma.client.faqItem.findUnique({ where: { id } }))!;
    await this.audit.record({ actorId: actor.id, action: 'faq.updated', entityType: 'faq', entityId: id, ip: actor.ip, data: { before: this.faqRow(before), after: this.faqRow(after) } });
    return this.faqRow(after);
  }

  /** Saves a new order; the list must hold every item exactly once. */
  async reorder(actor: Actor, list: 'faq' | 'resources', ids: string[]) {
    await this.manage(actor);
    const current = list === 'faq' ? await this.prisma.client.faqItem.findMany({ select: { id: true } }) : await this.prisma.client.publicResource.findMany({ select: { id: true } });
    const all = new Set(current.map((r) => r.id));
    if (ids.length !== all.size || new Set(ids).size !== ids.length || ids.some((x) => !all.has(x))) {
      throw new ConflictException({ statusCode: 409, message: 'فهرست در این فاصله تغییر کرده است. صفحه را دوباره باز کنید.', code: 'stale' });
    }
    await this.prisma.client.$transaction(
      ids.map((id, i) => (list === 'faq' ? this.prisma.client.faqItem.update({ where: { id }, data: { sortOrder: i + 1 } }) : this.prisma.client.publicResource.update({ where: { id }, data: { sortOrder: i + 1 } }))),
    );
    await this.audit.record({ actorId: actor.id, action: `${list}.reordered`, entityType: list === 'faq' ? 'faq' : 'resource', ip: actor.ip, data: { ids } });
    return list === 'faq' ? this.faq() : this.resources();
  }

  // ── Contact form & inbox (D-13) ─────────────────────────────────────────────
  /** Public. The honeypot and the hourly per-IP limit keep the inbox clean; a bot gets the same answer as a person. */
  async submitMessage(input: z.output<typeof contactMessageSchema>, ip: string | null): Promise<{ ok: true }> {
    if (input.website) return { ok: true };
    if (ip) {
      const recent = await this.prisma.client.contactMessage.count({ where: { ip, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
      if (recent >= this.config.contactMaxPerIpHour) throw new HttpException({ statusCode: 429, message: 'در یک ساعت گذشته چند پیام فرستاده‌اید. کمی بعد دوباره تلاش کنید.' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const m = await this.prisma.client.contactMessage.create({ data: { name: input.name, email: input.email, phone: input.phone, topic: input.topic, message: input.message, ip } });
    await this.audit.record({ action: 'contact.received', entityType: 'contact_message', entityId: m.id, ip, data: { topic: m.topic } });
    return { ok: true };
  }

  async messages(q: z.output<typeof messageQuerySchema>): Promise<AdminMessagePage> {
    const base: Prisma.ContactMessageWhereInput = q.q
      ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, { phone: { contains: q.q } }, { message: { contains: q.q, mode: 'insensitive' } }] }
      : {};
    const byStatus = (s: string): Prisma.ContactMessageWhereInput => (s === 'all' ? {} : s === 'open' ? { status: { in: ['new', 'read'] } } : { status: s as MessageStatus });
    const where = { ...base, ...byStatus(q.status) };
    const keys = [...MESSAGE_STATUSES, 'open', 'all'] as const;
    const [rows, total, ...counts] = await Promise.all([
      this.prisma.client.contactMessage.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (q.page - 1) * ADMIN_MESSAGES_PAGE_SIZE, take: ADMIN_MESSAGES_PAGE_SIZE }),
      this.prisma.client.contactMessage.count({ where }),
      ...keys.map((k) => this.prisma.client.contactMessage.count({ where: { ...base, ...byStatus(k) } })),
    ]);
    return {
      items: rows.map((m) => ({ id: m.id, name: m.name, email: m.email, phone: m.phone, topic: m.topic as ContactTopic, preview: m.message.slice(0, 140), status: m.status as MessageStatus, createdAt: m.createdAt.toISOString() })),
      total,
      page: q.page,
      pageSize: ADMIN_MESSAGES_PAGE_SIZE,
      counts: Object.fromEntries(keys.map((k, i) => [k, counts[i]!])) as AdminMessagePage['counts'],
    };
  }

  async message(id: string): Promise<AdminMessage> {
    const m = await this.prisma.client.contactMessage.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('این پیام پیدا نشد.');
    const people = await this.people([m.handledBy]);
    return {
      id: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      topic: m.topic as ContactTopic,
      message: m.message,
      status: m.status as MessageStatus,
      note: m.note,
      handledBy: m.handledBy ? (people.get(m.handledBy) ?? null) : null,
      handledAt: m.handledAt?.toISOString() ?? null,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  /** Opening a new message marks it read (no audit row: reading is not a change of record). */
  async openMessage(actor: Actor, id: string): Promise<AdminMessage> {
    const m = await this.message(id);
    if (m.status === 'new' && (await this.access.can(actor.id, 'content.manage'))) {
      await this.prisma.client.contactMessage.updateMany({ where: { id, status: 'new' }, data: { status: 'read' } });
      return this.message(id);
    }
    return m;
  }

  async updateMessage(actor: Actor, id: string, input: { status: MessageStatus; note: string | null; expectedUpdatedAt: string }): Promise<AdminMessage> {
    await this.manage(actor);
    const before = await this.message(id);
    const { count } = await this.prisma.client.contactMessage.updateMany({
      where: { id, updatedAt: new Date(input.expectedUpdatedAt) },
      data: { status: input.status, note: input.note, handledBy: actor.id, handledAt: new Date() },
    });
    if (count === 0) throw stale();
    await this.audit.record({ actorId: actor.id, action: 'contact.updated', entityType: 'contact_message', entityId: id, ip: actor.ip, data: { before: { status: before.status }, after: { status: input.status }, noteChanged: before.note !== input.note } });
    return this.message(id);
  }

  // ── Visual identity (§7.4) ──────────────────────────────────────────────────
  async brand(): Promise<BrandSettingsView> {
    const row = await this.branding.row();
    const people = await this.people([row?.updatedBy]);
    return { tokens: row?.tokens ?? this.branding.fallback(), updatedAt: row?.updatedAt.toISOString() ?? null, updatedBy: row?.updatedBy ? (people.get(row.updatedBy) ?? null) : null };
  }

  async uploadLogo(actor: Actor, slot: BrandLogoSlot, input: { name: string; body: Buffer }, expectedUpdatedAt: string | null): Promise<BrandSettingsView> {
    await this.manage(actor, 'content.brand');
    const url = await this.branding.uploadLogo(slot, input, actor.id, expectedUpdatedAt);
    if (!url) throw stale();
    await this.audit.record({ actorId: actor.id, action: 'brand.updated', entityType: 'brand', entityId: 'default', ip: actor.ip, data: { changed: ['logo'], slot, url, size: input.body.length } });
    return this.brand();
  }

  async removeLogo(actor: Actor, slot: BrandLogoSlot, expectedUpdatedAt: string | null): Promise<BrandSettingsView> {
    await this.manage(actor, 'content.brand');
    if (!await this.branding.removeLogo(slot, actor.id, expectedUpdatedAt)) throw stale();
    await this.audit.record({ actorId: actor.id, action: 'brand.updated', entityType: 'brand', entityId: 'default', ip: actor.ip, data: { changed: ['logo'], slot, removed: true } });
    return this.brand();
  }

  async uploadFont(actor: Actor, input: { name: string; body: Buffer; variable: boolean; weight?: BrandFontWeight; reset?: boolean }, expectedUpdatedAt: string | null): Promise<BrandSettingsView> {
    await this.manage(actor, 'content.brand');
    const asset = await this.branding.uploadFont(input, actor.id, expectedUpdatedAt);
    if (!asset) throw stale();
    await this.audit.record({ actorId: actor.id, action: 'brand.updated', entityType: 'brand', entityId: 'default', ip: actor.ip, data: { changed: ['fontFamily', 'customFont'], font: asset.name, size: input.body.length, variable: input.variable, weight: input.variable ? null : input.weight ?? '400', reset: !!input.reset } });
    return this.brand();
  }

  async saveBrand(actor: Actor, input: BrandInput, expectedUpdatedAt: string | null): Promise<BrandSettingsView> {
    await this.manage(actor, 'content.brand');
    const problems = brandProblems(input);
    if (problems.length) {
      throw new BadRequestException({ message: 'چند رنگ با هم کنتراست کافی ندارند.', fields: Object.fromEntries(problems.map((p) => [p.key, `کنتراست ${p.ratio.toFixed(2)} است؛ دست‌کم ۴٫۵ لازم است.`])) });
    }
    const before = await this.brand();
    const res = await this.branding.save(input, actor.id, expectedUpdatedAt);
    if (!res) throw stale();
    const changed = (Object.keys(input) as (keyof BrandInput)[]).filter((k) => before.tokens[k] !== input[k]);
    await this.audit.record({
      actorId: actor.id,
      action: 'brand.updated',
      entityType: 'brand',
      entityId: 'default',
      ip: actor.ip,
      data: { changed, before: Object.fromEntries(changed.map((k) => [k, before.tokens[k]])), after: Object.fromEntries(changed.map((k) => [k, input[k]])) },
    });
    return this.brand();
  }
}
