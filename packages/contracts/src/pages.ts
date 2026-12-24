import { z } from 'zod';
import { href, OFFERING_ICONS, P, text } from './content.js';

/**
 * Inner pages of the public website (About, Services, Contact) and the site-wide footer text.
 * Each is a versioned content block in the cms module, edited in Admin › Website & Content (3.5).
 * Organizational facts (address, phone, email, hours) stay null until hamed provides them: never invent them.
 */
const seo = z.object({ title: text(70), description: text(170) });
const nullableText = (max: number) => z.string().trim().max(max).nullable();

export const aboutContentSchema = z.object({
  seo,
  lead: text(320),
  sections: z.array(z.object({ title: text(80), body: text(2000) })).min(1).max(8),
});

export const servicesContentSchema = z.object({
  seo,
  lead: text(320),
  items: z.array(z.object({ icon: z.enum(OFFERING_ICONS), title: text(60), text: text(320), href: href.nullable() })).min(1).max(12),
});

export const contactContentSchema = z.object({
  seo,
  lead: text(320),
  address: nullableText(300),
  phone: nullableText(40),
  email: z.string().trim().email('ایمیل معتبر نیست.').nullable(),
  hours: nullableText(120),
  /** Optional link to a map service (https only). */
  mapUrl: z.string().trim().regex(/^https:\/\/[^\s]+$/, 'پیوند باید با https:// شروع شود.').nullable(),
});

export const siteContentSchema = z.object({
  footerIntro: text(240),
  copyright: text(120),
});

export const PAGE_BLOCKS = {
  about: aboutContentSchema,
  services: servicesContentSchema,
  contact: contactContentSchema,
  site: siteContentSchema,
} as const;
export type PageBlockKey = keyof typeof PAGE_BLOCKS;
export type AboutContent = z.infer<typeof aboutContentSchema>;
export type ServicesContent = z.infer<typeof servicesContentSchema>;
export type ContactContent = z.infer<typeof contactContentSchema>;
export type SiteContent = z.infer<typeof siteContentSchema>;
export type PageBlockContent<K extends PageBlockKey> = z.infer<(typeof PAGE_BLOCKS)[K]>;

export const DEFAULT_PAGE_BLOCKS: { [K in PageBlockKey]: PageBlockContent<K> } = {
  about: {
    seo: { title: 'درباره‌ی رادار', description: `${P} معرفی کوتاه رادار برای موتورهای جست‌وجو.` },
    lead: `${P} یک پاراگراف معرفی رادار و نسبت آن با اتاق بازرگانی اصفهان، از بخش محتوا.`,
    sections: [
      { title: 'ما که هستیم', body: `${P} معرفی رادار از بخش محتوا.` },
      { title: 'چرا رادار', body: `${P} هدف و مأموریت رادار از بخش محتوا.` },
      { title: 'چطور کار می‌کنیم', body: `${P} توضیح مسیر برنامه‌ها از بخش محتوا.` },
    ],
  },
  services: {
    seo: { title: 'خدمات رادار', description: `${P} توضیح کوتاه خدمات برای موتورهای جست‌وجو.` },
    lead: `${P} یک جمله درباره‌ی خدماتی که رادار به شرکت‌های صادراتی می‌دهد.`,
    items: [
      { icon: 'graduation-cap', title: 'آموزش صادرات', text: `${P} توضیح این خدمت از بخش محتوا.`, href: '/programs' },
      { icon: 'users', title: 'کوچینگ', text: `${P} توضیح این خدمت از بخش محتوا.`, href: null },
      { icon: 'handshake', title: 'منتورینگ', text: `${P} توضیح این خدمت از بخش محتوا.`, href: null },
      { icon: 'file-text', title: 'منابع آموزشی', text: `${P} توضیح این خدمت از بخش محتوا.`, href: '/resources' },
    ],
  },
  contact: {
    seo: { title: 'تماس با رادار', description: `${P} راه‌های تماس با رادار.` },
    lead: `${P} یک جمله درباره‌ی این‌که برای چه موضوعاتی با ما تماس بگیرند.`,
    address: null,
    phone: null,
    email: null,
    hours: null,
    mapUrl: null,
  },
  site: {
    footerIntro: `${P} معرفی کوتاه رادار از بخش محتوا.`,
    copyright: `${P} متن حق نشر از تنظیمات سایت.`,
  },
};

// ── News & Blog ───────────────────────────────────────────────────────────────
export const ARTICLE_TYPES = ['news', 'blog'] as const;
export type ArticleType = (typeof ARTICLE_TYPES)[number];
export const ARTICLE_TYPE_LABEL: Record<ArticleType, string> = { news: 'خبر', blog: 'بلاگ' };

export interface ArticleSummary {
  coverImageUrl?: string | null;
  id: string;
  slug: string;
  type: ArticleType;
  title: string;
  excerpt: string;
  /** ISO 8601 UTC. */
  publishedAt: string;
  /** Whole minutes, at least 1. */
  readingMinutes: number;
}
export interface ArticleDetail extends ArticleSummary {
  /** Light markup: blank line = paragraph, "## " heading, "- " list item. Rendered as text, never HTML. */
  body: string;
  updatedAt: string;
  related: ArticleSummary[];
}
export interface ArticlePage {
  items: ArticleSummary[];
  page: number;
  pageSize: number;
  total: number;
}

// ── Resources ─────────────────────────────────────────────────────────────────
export const RESOURCE_KINDS = ['guide', 'article', 'video', 'file', 'link'] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
export const RESOURCE_KIND_LABEL: Record<ResourceKind, string> = { guide: 'راهنما', article: 'مقاله', video: 'ویدیو', file: 'فایل', link: 'پیوند' };

export interface PublicResource {
  id: string;
  title: string;
  summary: string;
  kind: ResourceKind;
  href: string;
  publishedAt: string | null;
}
