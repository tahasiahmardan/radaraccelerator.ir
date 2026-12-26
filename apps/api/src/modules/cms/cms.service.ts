import { Injectable } from '@nestjs/common';
import {
  DEFAULT_HOME_CONTENT,
  featuredImageUrl,
  DEFAULT_PAGE_BLOCKS,
  homeContentSchema,
  PAGE_BLOCKS,
  type ArticleDetail,
  type ArticlePage,
  type ArticleSummary,
  type ArticleType,
  type FaqItem,
  type HomeContent,
  type HomePayload,
  type PageBlockContent,
  type PageBlockKey,
  type PublicResource,
  type ResourceKind,
} from '@radar/contracts';
import type { z } from 'zod';
import { PrismaService } from '../../core/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ARTICLE_IMAGE_PURPOSE, validateFeaturedImage } from '../files/featured-images.module.js';

/** Every editable block: its schema and the placeholder served until Admin saves one. */
const BLOCKS = {
  home: { schema: homeContentSchema, fallback: DEFAULT_HOME_CONTENT },
  ...Object.fromEntries(Object.entries(PAGE_BLOCKS).map(([k, schema]) => [k, { schema, fallback: DEFAULT_PAGE_BLOCKS[k as PageBlockKey] }])),
} as unknown as Record<BlockKey, { schema: z.ZodType; fallback: unknown }>;
export type BlockKey = 'home' | PageBlockKey;
export const BLOCK_KEYS = Object.keys(BLOCKS) as BlockKey[];

export const ARTICLE_PAGE_SIZE = 9;
/** Persian reading speed, words per minute. */
const WPM = 200;
const readingMinutes = (body: string) => Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / WPM));

type ArticleRow = { id: string; slug: string; type: string; title: string; excerpt: string; body: string; publishedAt: Date | null; coverFileId?: string | null };

/** Public service of the cms module. Other modules use this, never the cms tables. */
@Injectable()
export class CmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Versioned blocks ────────────────────────────────────────────────────────
  async block<K extends BlockKey>(key: K): Promise<{ content: K extends PageBlockKey ? PageBlockContent<K> : z.infer<typeof homeContentSchema>; version: number }> {
    const def = BLOCKS[key];
    const row = await this.prisma.client.contentBlock.findUnique({ where: { key } });
    // Stored data is re-validated; a block that no longer matches the schema falls back to defaults instead of breaking the site.
    const parsed = row ? def.schema.safeParse(row.data) : null;
    return parsed?.success ? { content: parsed.data as never, version: row!.version } : { content: def.fallback as never, version: 0 };
  }

  async home(): Promise<HomePayload> {
    const [{ content, version }, faq] = await Promise.all([this.block('home'), this.faq({ homeOnly: true })]);
    return { content, faq: faq.slice(0, 6).map(({ id, question, answer }) => ({ id, question, answer })), version };
  }

  /**
   * Saves a new version of a block. The previous version is kept in content_block_versions,
   * and `expectedVersion` prevents two editors from silently overwriting each other.
   */
  async saveBlock(key: BlockKey, content: unknown, expectedVersion: number, actorId: string): Promise<{ version: number } | { conflict: number }> {
    const data = BLOCKS[key].schema.parse(content) as object;
    if (key === 'home') {
      const { desktopFileId, mobileFileId } = (data as HomeContent).journey;
      await Promise.all([desktopFileId, mobileFileId].map((id) => validateFeaturedImage(this.prisma, id, ARTICLE_IMAGE_PURPOSE)));
    }
    return this.prisma.client.$transaction(async (tx) => {
      const current = await tx.contentBlock.findUnique({ where: { key } });
      const currentVersion = current?.version ?? 0;
      if (currentVersion !== expectedVersion) return { conflict: currentVersion };
      const version = currentVersion + 1;
      await tx.contentBlock.upsert({ where: { key }, create: { key, data, version, updatedBy: actorId }, update: { data, version, updatedBy: actorId } });
      await tx.contentBlockVersion.create({ data: { key, version, data, createdBy: actorId } });
      await this.audit.record({ actorId, action: 'content.published', entityType: 'content_block', entityId: key, data: { version } });
      return { version };
    });
  }

  // ── FAQ ─────────────────────────────────────────────────────────────────────
  async faq({ homeOnly = false } = {}): Promise<FaqItem[]> {
    const rows = await this.prisma.client.faqItem.findMany({
      where: { published: true, ...(homeOnly ? { showOnHome: true } : {}) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      take: 200,
    });
    return rows.map((f) => ({ id: f.id, question: f.question, answer: f.answer, category: f.category }));
  }

  // ── News & Blog ─────────────────────────────────────────────────────────────
  private summary(a: ArticleRow): ArticleSummary {
    return { id: a.id, slug: a.slug, type: a.type as ArticleType, title: a.title, excerpt: a.excerpt, ...(a.coverFileId ? { coverImageUrl: featuredImageUrl(a.coverFileId) } : {}), publishedAt: a.publishedAt!.toISOString(), readingMinutes: readingMinutes(a.body) };
  }

  /** Published and not scheduled for later. */
  private visible(now: Date) {
    return { status: 'published' as const, publishedAt: { lte: now } };
  }

  async articles(type: ArticleType | null, page: number, now = new Date()): Promise<ArticlePage> {
    const where = { ...this.visible(now), ...(type ? { type } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.client.article.findMany({ where, orderBy: [{ featured: 'desc' }, { publishedAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * ARTICLE_PAGE_SIZE, take: ARTICLE_PAGE_SIZE }),
      this.prisma.client.article.count({ where }),
    ]);
    return { items: rows.map((r) => this.summary(r)), page, pageSize: ARTICLE_PAGE_SIZE, total };
  }

  async article(slug: string, now = new Date()): Promise<ArticleDetail | null> {
    const a = await this.prisma.client.article.findFirst({ where: { slug, ...this.visible(now) } });
    if (!a) return null;
    const related = await this.prisma.client.article.findMany({
      where: { ...this.visible(now), type: a.type, id: { not: a.id } },
      orderBy: { publishedAt: 'desc' },
      take: 3,
    });
    return { ...this.summary(a), body: a.body, updatedAt: a.updatedAt.toISOString(), related: related.map((r) => this.summary(r)) };
  }

  // ── Resources ───────────────────────────────────────────────────────────────
  async resources(kind: ResourceKind | null): Promise<PublicResource[]> {
    const rows = await this.prisma.client.publicResource.findMany({
      where: { status: 'published', ...(kind ? { kind } : {}) },
      orderBy: [{ sortOrder: 'asc' }, { publishedAt: 'desc' }],
      take: 200,
    });
    return rows.map((r) => ({ id: r.id, title: r.title, summary: r.summary, kind: r.kind as ResourceKind, href: r.href, publishedAt: r.publishedAt?.toISOString() ?? null }));
  }
}
