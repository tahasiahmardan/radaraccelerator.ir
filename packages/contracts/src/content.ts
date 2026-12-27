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

export const P = '[جای‌گذار]';
export const JOURNEY_ICONS = ['contact', 'assessment', 'messages', 'earth', 'target', 'package', 'chart', 'documents', 'handshake', 'training'] as const;
export type JourneyIcon = (typeof JOURNEY_ICONS)[number];

const milestones = [
  { title: 'ثبت‌نام شرکت', text: 'تکمیل پروفایل شرکت', icon: 'contact' },
  { title: 'درخواست و ارزیابی', text: 'بررسی آمادگی صادرات', icon: 'assessment' },
  { title: 'شتاب‌دهی', text: 'همراهی کوچ و منتور', icon: 'messages' },
  { title: 'ورود به بازار هدف', text: 'اجرای برنامهٔ صادرات', icon: 'earth' },
] as const;

const journeyStep = z.object({ title: text(50), text: text(180), icon: z.enum(JOURNEY_ICONS).optional() });

// Older home versions may have only artwork or steps without icons. Keep authored copy,
// omit obsolete artwork fields and supply the milestones previously shown on the public page.
export const homeJourneySchema = z.object({
  title: text(60),
  steps: z.array(journeyStep).min(2).max(6).optional(),
}).transform(({ title, steps }) => {
  const oldTitles = ['ثبت‌نام و تکمیل پروفایل', 'درخواست و ارزیابی', 'شتاب‌دهی با کوچ و منتور', 'ورود به بازار هدف'];
  const defaults = !steps || (steps.length === oldTitles.length && steps.every((step, index) =>
    !step.icon && step.title === oldTitles[index] && step.text === `${P} توضیح کوتاه مرحله.`));
  return {
    title,
    steps: defaults ? milestones.map((step) => ({ ...step })) : steps.map((step, index) => ({
      ...step, icon: step.icon ?? milestones[index]?.icon ?? 'target',
    })),
  };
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
  journey: { title: 'مسیر شما از آغاز تا توسعه صادرات', steps: milestones.map((step) => ({ ...step })) },
  programs: { title: 'برنامه‌های پیش رو', empty: 'فعلاً ثبت‌نام هیچ برنامه‌ای باز نیست. برنامه‌های بعدی همین‌جا اعلام می‌شوند.' },
  faq: { title: 'سؤالات متداول', subtitle: null },
  closing: { title: 'آماده‌ی شروع هستید؟', text: `${P} یک جمله برای دعوت به ثبت‌نام، از بخش محتوا.`, cta: { label: 'ثبت نام', href: '/register' } },
};
