import { z } from 'zod';

/**
 * Public-site content managed by Admin (Website & Content). Stored as versioned blocks; every
 * save keeps the previous version (nothing silently overwritten). Text marked [جای‌گذار] is a
 * placeholder until real content is entered; never replace it with invented facts.
 */
export const OFFERING_ICONS = ['graduation-cap', 'users', 'handshake', 'network', 'file-text', 'globe'] as const;
export type OfferingIcon = (typeof OFFERING_ICONS)[number];

export const text = (max: number) => z.string().trim().min(1, 'این فیلد را پر کنید.').max(max, `حداکثر ${max} کاراکتر.`);
/** Internal paths only ("/programs") or https links; no javascript: or protocol-relative URLs. */
export const href = z.string().trim().regex(/^(\/(?!\/)[^\s]*|https:\/\/[^\s]+)$/, 'پیوند باید با / یا https:// شروع شود.');
export const cta = z.object({ label: text(40), href });

// Keep legacy steps in versioned blocks. The editor now publishes artwork, not individual steps.
const homeJourneySchema = z.object({
  title: text(60),
  steps: z.array(z.object({ title: text(50), text: text(180) })).min(2).max(6).optional(),
  desktopFileId: z.uuid().nullish(),
  mobileFileId: z.uuid().nullish(),
  alt: z.string().trim().max(600).nullish(),
}).superRefine((value, ctx) => {
  if (value.mobileFileId && !value.desktopFileId) {
    ctx.addIssue({ code: 'custom', path: ['desktopFileId'], message: 'برای تصویر موبایل، تصویر اصلی را هم انتخاب کنید.' });
  }
  if (value.desktopFileId && !value.alt) {
    ctx.addIssue({ code: 'custom', path: ['alt'], message: 'مراحل تصویر را برای کاربرانی که آن را نمی‌بینند بنویسید.' });
  }
});

export const homeContentSchema = z.object({
  seo: z.object({ title: text(70), description: text(170) }),
  hero: z.object({ badge: z.string().trim().max(60).nullable(), title: text(80), subtitle: text(260), primaryCta: cta, secondaryCta: cta.nullable() }),
  offerings: z.object({ title: text(60), items: z.array(z.object({ icon: z.enum(OFFERING_ICONS), title: text(50), text: text(180) })).min(2).max(6) }),
  journey: homeJourneySchema,
  programs: z.object({ title: text(60), empty: text(160) }),
  faq: z.object({ title: text(60), subtitle: z.string().trim().max(200).nullable() }),
  closing: z.object({ title: text(80), text: text(220), cta }),
});
export type HomeContent = z.infer<typeof homeContentSchema>;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  /** Group heading on the FAQ page; null = general. */
  category?: string | null;
}


export interface HomePayload {
  content: HomeContent;
  faq: FaqItem[];
  version: number;
}

export const P = '[جای‌گذار]';
/** Served when Admin has not saved home content yet (also in production). */
export const DEFAULT_HOME_CONTENT: HomeContent = {
  seo: { title: 'رادار، شتابدهنده آنلاین صادرات', description: `${P} توضیح کوتاه رادار برای موتورهای جست‌وجو، از بخش محتوا.` },
  hero: {
    badge: null,
    title: 'صادرات را جدی شروع کنید',
    subtitle: `${P} یک جمله‌ی معرفی از بخش محتوا: آموزش، کوچینگ و منتورینگ برای شرکت‌هایی که می‌خواهند وارد بازار جهانی شوند.`,
    primaryCta: { label: 'شروع مسیر صادرات', href: '/register' },
    secondaryCta: { label: 'آشنایی با برنامه‌ها', href: '/programs' },
  },
  offerings: {
    title: 'رادار چه می‌دهد',
    items: [
      { icon: 'graduation-cap', title: 'آموزش صادرات', text: `${P} دوره‌ها و منابع آموزشی برنامه.` },
      { icon: 'users', title: 'کوچینگ', text: `${P} همراهی کوچ در طول برنامه.` },
      { icon: 'handshake', title: 'منتورینگ', text: `${P} جلسه با متخصصان صادرات.` },
      { icon: 'network', title: 'شبکه‌ی خدمات', text: `${P} معرفی ارائه‌دهندگان خدمات صادراتی.` },
    ],
  },
  journey: {
    title: 'مسیر شرکت شما در رادار',
    steps: [
      { title: 'ثبت‌نام و تکمیل پروفایل', text: `${P} توضیح کوتاه مرحله.` },
      { title: 'درخواست و ارزیابی', text: `${P} توضیح کوتاه مرحله.` },
      { title: 'شتاب‌دهی با کوچ و منتور', text: `${P} توضیح کوتاه مرحله.` },
      { title: 'ورود به بازار هدف', text: `${P} توضیح کوتاه مرحله.` },
    ],
  },
  programs: { title: 'برنامه‌های پیش رو', empty: 'فعلاً ثبت‌نام هیچ برنامه‌ای باز نیست. برنامه‌های بعدی همین‌جا اعلام می‌شوند.' },
  faq: { title: 'سؤالات متداول', subtitle: null },
  closing: { title: 'آماده‌ی شروع هستید؟', text: `${P} یک جمله برای دعوت به ثبت‌نام، از بخش محتوا.`, cta: { label: 'ثبت نام', href: '/register' } },
};
