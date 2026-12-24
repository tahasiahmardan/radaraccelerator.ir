import { z } from 'zod';
import { CUSTOM_BRAND_FONT, type BrandTokens } from './branding.js';
import { href, text } from './content.js';
import { ARTICLE_TYPES, RESOURCE_KINDS, type ArticleType, type PageBlockKey, type ResourceKind } from './pages.js';

/**
 * Admin › Website & Content (Admin spec §7): page blocks, news & blog, resources, FAQ, the contact
 * inbox (D-13) and the global visual identity (§7.4). Images of articles arrive with the files module.
 */

const expectedUpdatedAt = z.iso.datetime({ offset: true });
const optionalText = (max: number) => z.string().trim().max(max, `حداکثر ${max} کاراکتر.`);

// ── Page blocks ───────────────────────────────────────────────────────────────
export type ContentBlockKey = 'home' | PageBlockKey;
export const CONTENT_BLOCK_KEYS: ContentBlockKey[] = ['home', 'about', 'services', 'contact', 'site'];
export const CONTENT_BLOCK_META: Record<ContentBlockKey, { label: string; hint: string; path: string | null }> = {
  home: { label: 'صفحه‌ی خانه', hint: 'متن بالای صفحه، خدمات، مسیر، دعوت پایانی و سئو.', path: '/' },
  about: { label: 'درباره‌ی رادار', hint: 'معرفی و بخش‌های صفحه‌ی درباره.', path: '/about' },
  services: { label: 'خدمات', hint: 'فهرست خدمات با آیکون و پیوند.', path: '/services' },
  contact: { label: 'تماس با ما', hint: 'نشانی، تلفن، ایمیل، ساعت پاسخ‌گویی و نقشه.', path: '/contact' },
  site: { label: 'فوتر سایت', hint: 'معرفی کوتاه و متن حق نشر پایین همه‌ی صفحه‌ها.', path: null },
};

export interface ContentBlockRow {
  key: ContentBlockKey;
  version: number;
  updatedAt: string | null;
  updatedBy: { id: string; fullName: string } | null;
}
export interface ContentBlockVersionRow {
  version: number;
  createdAt: string;
  createdBy: { id: string; fullName: string } | null;
}
export interface ContentBlockDetail<T = unknown> extends ContentBlockRow {
  content: T;
  versions: ContentBlockVersionRow[];
}

// ── News & Blog ───────────────────────────────────────────────────────────────
export const CONTENT_STATUSES = ['draft', 'published', 'archived'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = { draft: 'پیش‌نویس', published: 'منتشرشده', archived: 'بایگانی' };

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slug = z.string().trim().toLowerCase().min(3, 'دست‌کم ۳ نویسه.').max(80, 'حداکثر ۸۰ نویسه.').regex(SLUG_RE, 'فقط حروف کوچک انگلیسی، عدد و خط تیره.');
const tags = z.array(z.string().trim().min(1).max(30, 'هر برچسب حداکثر ۳۰ نویسه.')).max(8, 'حداکثر ۸ برچسب.');

export const articleInputSchema = z
  .object({
    coverFileId: z.uuid().nullable().optional(),
    type: z.enum(ARTICLE_TYPES),
    title: text(120),
    slug,
    excerpt: text(300),
    body: text(20000),
    tags,
    featured: z.boolean(),
    status: z.enum(CONTENT_STATUSES),
    /** Publication time (UTC). Later than now = scheduled. Required when published. */
    publishedAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .superRefine((a, ctx) => {
    if (a.status === 'published' && !a.publishedAt) ctx.addIssue({ code: 'custom', path: ['publishedAt'], message: 'زمان انتشار را تعیین کنید.' });
  });
export const createArticleSchema = articleInputSchema;
export const updateArticleSchema = z.object({ article: articleInputSchema, expectedUpdatedAt });
export type ArticleInput = z.infer<typeof articleInputSchema>;

export const articleQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  type: z.enum([...ARTICLE_TYPES, 'all']).optional().default('all'),
  status: z.enum([...CONTENT_STATUSES, 'scheduled', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
});
export const ADMIN_ARTICLES_PAGE_SIZE = 20;

export interface AdminArticleRow {
  id: string;
  type: ArticleType;
  title: string;
  slug: string;
  status: ContentStatus;
  publishedAt: string | null;
  featured: boolean;
  tags: string[];
  updatedAt: string;
}
export interface AdminArticlePage {
  items: AdminArticleRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<ContentStatus | 'scheduled' | 'all', number>;
}
export interface AdminArticle extends AdminArticleRow {
  coverFileId?: string | null;
  excerpt: string;
  body: string;
  createdAt: string;
}

/** Scheduled = published with a time still in the future. */
export const isScheduled = (a: { status: ContentStatus; publishedAt: string | null }, now = new Date()) =>
  a.status === 'published' && !!a.publishedAt && new Date(a.publishedAt) > now;

// ── Resources ─────────────────────────────────────────────────────────────────
export const resourceInputSchema = z.object({
  title: text(120),
  summary: text(300),
  kind: z.enum(RESOURCE_KINDS),
  href,
  status: z.enum(CONTENT_STATUSES),
});
export const saveResourceSchema = z.object({ resource: resourceInputSchema, expectedUpdatedAt: expectedUpdatedAt.optional() });
export interface AdminResource {
  id: string;
  title: string;
  summary: string;
  kind: ResourceKind;
  href: string;
  status: ContentStatus;
  sortOrder: number;
  publishedAt: string | null;
  updatedAt: string;
}

// ── FAQ ───────────────────────────────────────────────────────────────────────
export const faqInputSchema = z.object({
  question: text(200),
  answer: text(2000),
  category: optionalText(60).transform((v) => v || null),
  published: z.boolean(),
  showOnHome: z.boolean(),
});
export const saveFaqSchema = z.object({ item: faqInputSchema, expectedUpdatedAt: expectedUpdatedAt.optional() });
export interface AdminFaqItem {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  published: boolean;
  showOnHome: boolean;
  sortOrder: number;
  updatedAt: string;
}
/** New order of a list (FAQ or resources): every id once. */
export const reorderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(500) });

// ── Contact form & inbox (D-13) ───────────────────────────────────────────────
export const CONTACT_TOPICS = ['programs', 'partnership', 'media', 'technical', 'other'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export const CONTACT_TOPIC_LABELS: Record<ContactTopic, string> = {
  programs: 'برنامه‌ها و ثبت‌نام',
  partnership: 'همکاری',
  media: 'رسانه',
  technical: 'مشکل فنی سایت',
  other: 'موضوع دیگر',
};
const IR_MOBILE = /^09\d{9}$/;

export const contactMessageSchema = z
  .object({
    name: text(80),
    email: z.string().trim().max(120).transform((v) => v || null).pipe(z.email('ایمیل معتبر نیست.').nullable()),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[\s-]/g, '') || null)
      .pipe(z.string().regex(IR_MOBILE, 'شماره‌ی موبایل ۱۱ رقمی، مثل ۰۹۱۲۳۴۵۶۷۸۹.').nullable()),
    topic: z.enum(CONTACT_TOPICS),
    message: z.string().trim().min(10, 'دست‌کم ۱۰ نویسه بنویسید.').max(3000, 'حداکثر ۳۰۰۰ نویسه.'),
    /** Honeypot: people never fill it. */
    website: z.string().max(200).optional().default(''),
  })
  .superRefine((m, ctx) => {
    if (!m.email && !m.phone) ctx.addIssue({ code: 'custom', path: ['email'], message: 'ایمیل یا شماره‌ی موبایل لازم است تا بتوانیم پاسخ دهیم.' });
  });
export type ContactMessageInput = z.input<typeof contactMessageSchema>;

export const MESSAGE_STATUSES = ['new', 'read', 'answered', 'archived'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];
export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = { new: 'تازه', read: 'خوانده‌شده', answered: 'پاسخ داده شد', archived: 'بایگانی' };

export const messageQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  status: z.enum([...MESSAGE_STATUSES, 'open', 'all']).optional().default('open'),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
});
export const ADMIN_MESSAGES_PAGE_SIZE = 25;
export const updateMessageSchema = z.object({
  status: z.enum(MESSAGE_STATUSES),
  note: optionalText(2000).nullable().transform((v) => v || null),
  expectedUpdatedAt,
});

export interface AdminMessageRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  topic: ContactTopic;
  preview: string;
  status: MessageStatus;
  createdAt: string;
}
export interface AdminMessage extends Omit<AdminMessageRow, 'preview'> {
  message: string;
  note: string | null;
  handledBy: { id: string; fullName: string } | null;
  handledAt: string | null;
  updatedAt: string;
}
export interface AdminMessagePage {
  items: AdminMessageRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<MessageStatus | 'open' | 'all', number>;
}

// ── Visual identity (§7.4) ────────────────────────────────────────────────────
/** Fonts the platform ships (self-hosted, OFL). Others are added with their files, never by name only. */
export const BRAND_FONTS = ['Vazirmatn', CUSTOM_BRAND_FONT] as const;
const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'رنگ را به‌صورت #RRGGBB بنویسید.').transform((v) => v.toUpperCase());
export const brandInputSchema = z.object({
  name: text(40),
  tagline: text(120),
  primary: hex,
  primaryText: hex,
  link: hex,
  accent: hex,
  accentText: hex,
  ink: hex,
  background: hex,
  fontFamily: z.enum(BRAND_FONTS),
});
export const saveBrandSchema = z.object({ brand: brandInputSchema, expectedUpdatedAt: expectedUpdatedAt.nullable() });
export type BrandInput = z.infer<typeof brandInputSchema>;
export interface BrandSettingsView {
  tokens: BrandTokens;
  updatedAt: string | null;
  updatedBy: { id: string; fullName: string } | null;
}

function luminance(c: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** WCAG contrast ratio of two #RRGGBB colours. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** The text/background pairs the interface relies on; each must reach AA (4.5:1). */
export const BRAND_PAIRS: { key: string; label: string; fg: keyof BrandInput; bg: keyof BrandInput }[] = [
  { key: 'primary', label: 'متن دکمه‌ی اصلی روی رنگ اصلی', fg: 'primaryText', bg: 'primary' },
  { key: 'accent', label: 'متن روی رنگ تأکیدی', fg: 'accentText', bg: 'accent' },
  { key: 'link', label: 'پیوند روی زمینه', fg: 'link', bg: 'background' },
  { key: 'ink', label: 'متن روی زمینه', fg: 'ink', bg: 'background' },
];
export const MIN_CONTRAST = 4.5;

export function brandProblems(b: BrandInput): { key: string; label: string; ratio: number }[] {
  return BRAND_PAIRS.map((p) => ({ key: p.key, label: p.label, ratio: contrastRatio(b[p.fg] as string, b[p.bg] as string) })).filter((p) => p.ratio < MIN_CONTRAST);
}
