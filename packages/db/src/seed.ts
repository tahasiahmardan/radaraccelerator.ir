/**
 * Development / staging seed, plus an explicitly opted-in, one-time Production demo import.
 * Production imports only the program/form/user/company fixtures, with no login-capable accounts.
 */
import path from 'node:path';
import { config } from 'dotenv';
import { DEFAULT_BRAND_TOKENS, defaultStages, normalizeMobile, type BrandTokens, type FormDefinition } from '@radar/contracts';
import { applyBaseline } from './baseline.js';
import { createPrismaClient, type LifecycleLevel, type LifecycleSubStatus, type Role, type Prisma } from './index.js';

config({ path: path.resolve(import.meta.dirname, '../../../.env') });

const client = createPrismaClient();
const productionDemo = process.argv.includes('--production-demo');
const production = process.env.APP_ENV === 'production' || (!process.env.APP_ENV && process.env.NODE_ENV === 'production');
const demoMobile = (mobile: string) => productionDemo ? `demo-user-${mobile.slice(-2)}` : mobile;
const DEMO_IMPORT_ACTION = 'system.production_demo_seeded.v1';

export const DEFAULT_BRAND: BrandTokens = DEFAULT_BRAND_TOKENS;

const PROGRAM_ID = '00000000-0000-4000-8000-000000000001';
/** A second test program with an open application window, so the public site shows a live call. */
const UPCOMING_PROGRAM_ID = '00000000-0000-4000-8000-000000000002';
/** A finished test program, so the public programs page shows its "completed" section. */
const COMPLETED_PROGRAM_ID = '00000000-0000-4000-8000-000000000003';
/** A draft in the program builder, so the admin list shows every state. Never public. */
const DRAFT_PROGRAM_ID = '00000000-0000-4000-8000-000000000004';
const DAY = 24 * 60 * 60 * 1000;

/** Placeholder public content for test programs; real text is entered by Admin in the program builder. */
const testPublic = (slug: string) => ({
  slug,
  summary: '[جای‌گذار] خلاصه‌ی یک‌خطی برنامه که مدیر در تنظیمات برنامه وارد می‌کند.',
  publicInfo: {
    description:
      '[جای‌گذار] معرفی برنامه از تنظیمات برنامه خوانده می‌شود: هدف، مخاطب و آن‌چه شرکت‌ها در پایان به دست می‌آورند.\n\n[جای‌گذار] پاراگراف دوم معرفی.',
    eligibility: ['[جای‌گذار] شرط اول از تنظیمات برنامه', '[جای‌گذار] شرط دوم از تنظیمات برنامه', '[جای‌گذار] شرط سوم از تنظیمات برنامه'],
  },
});

/** Test evaluation forms for the coaches' stages of the open test call (5.2). Real criteria come from hamed. */
const CV_TEMPLATE_ID = '00000000-0000-4000-8200-000000000011';
const CV_VERSION_ID = '00000000-0000-4000-8200-000000000012';
const INTERVIEW_TEMPLATE_ID = '00000000-0000-4000-8200-000000000021';
const INTERVIEW_VERSION_ID = '00000000-0000-4000-8200-000000000022';
const TEST_CV_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'cvcrit',
      title: '[آزمایشی] معیارهای بررسی رزومه',
      description: '[جای‌گذار] معیارهای واقعی را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'cvexp', type: 'score', label: '[آزمایشی] سابقه و تجربه‌ی تیم', required: true, weight: 2 },
        { id: 'cvexport', type: 'score', label: '[آزمایشی] آمادگی صادراتی محصول', required: true, weight: 2 },
        { id: 'cvdocs', type: 'score', label: '[آزمایشی] کامل بودن مدارک', required: true, weight: 1 },
        { id: 'cvflag', type: 'yes_no', label: '[آزمایشی] مدرکی کم است؟', required: false },
      ],
    },
  ],
};
const TEST_INTERVIEW_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'ivcrit',
      title: '[آزمایشی] معیارهای مصاحبه‌ی اولیه',
      description: '[جای‌گذار] معیارهای واقعی را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'ivteam', type: 'score', label: '[آزمایشی] انسجام و تعهد تیم', required: true, weight: 1 },
        { id: 'ivplan', type: 'score', label: '[آزمایشی] روشن بودن برنامه‌ی صادراتی', required: true, weight: 1 },
        { id: 'ivwho', type: 'short_text', label: '[آزمایشی] چه کسانی در مصاحبه بودند؟', required: false, maxLength: 200 },
      ],
    },
  ],
};

/** Test forms for the mentor's and the evaluator's stages of the open test call (5.3). Real criteria come from hamed. */
const LANGUAGE_TEMPLATE_ID = '00000000-0000-4000-8200-000000000031';
const LANGUAGE_VERSION_ID = '00000000-0000-4000-8200-000000000032';
const BUSINESS_TEMPLATE_ID = '00000000-0000-4000-8200-000000000041';
const BUSINESS_VERSION_ID = '00000000-0000-4000-8200-000000000042';
const TEST_LANGUAGE_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'lgcrit',
      title: '[آزمایشی] معیارهای ارزیابی زبان',
      description: '[جای‌گذار] معیارهای واقعی را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'lgspeak', type: 'score', label: '[آزمایشی] مکالمه‌ی تجاری', required: true, weight: 2 },
        { id: 'lgwrite', type: 'score', label: '[آزمایشی] مکاتبه‌ی تجاری', required: true, weight: 1 },
        { id: 'lglang', type: 'short_text', label: '[آزمایشی] زبان ارزیابی‌شده', required: false, maxLength: 100 },
      ],
    },
  ],
};
const TEST_BUSINESS_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'bkcrit',
      title: '[آزمایشی] معیارهای دانش کسب‌وکار',
      description: '[جای‌گذار] معیارهای واقعی را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'bkmarket', type: 'score', label: '[آزمایشی] شناخت بازار هدف', required: true, weight: 2 },
        { id: 'bkmodel', type: 'score', label: '[آزمایشی] مدل کسب‌وکار و قیمت‌گذاری', required: true, weight: 2 },
        { id: 'bkrules', type: 'score', label: '[آزمایشی] آشنایی با مقررات صادرات', required: true, weight: 1 },
      ],
    },
  ],
};

/** Test company-report form (6.1c): admins pick it for a program's reporting activities. Real questions come from hamed. */
const REPORT_TEMPLATE_ID = '00000000-0000-4000-8200-000000000061';
const REPORT_VERSION_ID = '00000000-0000-4000-8200-000000000062';
const TEST_REPORT_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'rpprog',
      title: '[آزمایشی] پیشرفت این دوره',
      description: '[جای‌گذار] پرسش‌های واقعی گزارش را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'rpdone', type: 'long_text', label: '[آزمایشی] کارهای انجام‌شده در این دوره', required: true, maxLength: 3000 },
        { id: 'rpblock', type: 'long_text', label: '[آزمایشی] چالش‌ها و موانع', required: true, maxLength: 3000 },
        { id: 'rpleads', type: 'number', label: '[آزمایشی] تعداد مشتریان بالقوه‌ی تازه', required: false, min: 0, max: 100000 },
        { id: 'rpdocs', type: 'file', label: '[آزمایشی] مستندات پشتیبان', required: false, fileKinds: ['pdf', 'image', 'word', 'excel'], maxFiles: 5, maxSizeMb: 10 },
      ],
    },
  ],
};

/** Test council evaluation form for the open test call (5.4): accept from 4, conditional from 3. Real parameters come from hamed. */
const COUNCIL_TEMPLATE_ID = '00000000-0000-4000-8200-000000000051';
const COUNCIL_VERSION_ID = '00000000-0000-4000-8200-000000000052';
const TEST_COUNCIL_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'cccrit',
      title: '[آزمایشی] معیارهای ارزیابی نهایی شورا',
      description: '[جای‌گذار] حدود ده معیار واقعی را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'ccteam', type: 'score', label: '[آزمایشی] توان و تعهد تیم', required: true, weight: 2 },
        { id: 'ccproduct', type: 'score', label: '[آزمایشی] آمادگی محصول برای صادرات', required: true, weight: 2 },
        { id: 'ccmarket', type: 'score', label: '[آزمایشی] شناخت بازار هدف', required: true, weight: 1 },
        { id: 'ccfit', type: 'score', label: '[آزمایشی] تناسب با برنامه', required: true, weight: 1 },
      ],
    },
  ],
};

/** Test project evaluation form (6.5b, P-54): the admin picks it for a program. Real parameters (about ten) come from hamed. */
const PROJECT_TEMPLATE_ID = '00000000-0000-4000-8200-000000000071';
const PROJECT_VERSION_ID = '00000000-0000-4000-8200-000000000072';
const TEST_PROJECT_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'pecrit',
      title: '[آزمایشی] معیارهای ارزیابی پروژه و عملکرد',
      description: '[جای‌گذار] حدود ده معیار واقعی را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'peresult', type: 'score', label: '[آزمایشی] دستیابی به نتیجه‌ی موردانتظار', required: true, weight: 2 },
        { id: 'pequality', type: 'score', label: '[آزمایشی] کیفیت تحویل‌ها', required: true, weight: 2 },
        { id: 'petime', type: 'score', label: '[آزمایشی] پایبندی به زمان‌بندی', required: true, weight: 1 },
        { id: 'peteam', type: 'score', label: '[آزمایشی] عملکرد تیم', required: true, weight: 1 },
        { id: 'penext', type: 'long_text', label: '[آزمایشی] پیشنهاد برای گام بعد', required: false, maxLength: 1500 },
      ],
    },
  ],
};

/** Test application form for the open test call, so the application flow (4.2) can be tried end to end. Real forms come from hamed. */
const APPLICATION_TEMPLATE_ID = '00000000-0000-4000-8200-000000000001';
const APPLICATION_VERSION_ID = '00000000-0000-4000-8200-000000000002';
const opts = (...labels: string[]) => labels.map((label, i) => ({ id: `opt${i + 1}x`, label }));
const TEST_APPLICATION_FORM: FormDefinition = {
  scoring: { min: 1, max: 5 },
  sections: [
    {
      id: 'motive',
      title: '[آزمایشی] انگیزه و هدف',
      description: '[جای‌گذار] پرسش‌های واقعی فرم درخواست را مدیر در فرم‌ساز تعریف می‌کند.',
      fields: [
        { id: 'whyjoin', type: 'long_text', label: '[آزمایشی] چرا می‌خواهید در این برنامه شرکت کنید؟', required: true, maxLength: 1500 },
        { id: 'goal', type: 'single_choice', label: '[آزمایشی] مهم‌ترین هدف صادراتی شما در یک سال آینده', required: true, options: opts('[آزمایشی] اولین صادرات', '[آزمایشی] ورود به بازار تازه', '[آزمایشی] افزایش حجم صادرات فعلی') },
        { id: 'motivescore', type: 'score', label: '[آزمایشی] ارزیابی کارشناس: انگیزه و هدف', required: false, weight: 1 },
      ],
    },
    {
      id: 'ready',
      title: '[آزمایشی] آمادگی صادراتی',
      fields: [
        { id: 'tradecard', type: 'yes_no', label: '[آزمایشی] کارت بازرگانی دارید؟', required: true },
        { id: 'staff', type: 'number', label: '[آزمایشی] تعداد کارکنان', required: false, min: 1, max: 5000 },
        { id: 'markets', type: 'multi_choice', label: '[آزمایشی] بازارهای هدف', required: true, options: opts('[آزمایشی] کشورهای همسایه', '[آزمایشی] آسیای میانه', '[آزمایشی] اروپا', '[آزمایشی] آفریقا') },
        { id: 'catalog', type: 'file', label: '[آزمایشی] کاتالوگ محصول یا معرفی‌نامه‌ی شرکت', help: '[جای‌گذار] PDF یا تصویر، حداکثر سه فایل.', required: false, fileKinds: ['pdf', 'image'], maxFiles: 3, maxSizeMb: 10 },
      ],
    },
    {
      id: 'commit',
      title: '[آزمایشی] تیم و تعهد',
      fields: [
        { id: 'owner', type: 'short_text', label: '[آزمایشی] چه کسی از تیم پیگیری برنامه را بر عهده دارد؟', required: true, maxLength: 120 },
        { id: 'attend', type: 'yes_no', label: '[آزمایشی] حضور در جلسات هفتگی برنامه را می‌پذیرید؟', required: true },
        { id: 'notes', type: 'long_text', label: '[آزمایشی] توضیح دیگری دارید؟', required: false, maxLength: 1000 },
      ],
    },
  ],
};

/** Placeholder FAQ for test/staging only. Real questions come from hamed (inputs-needed.md). */
const SEED_FAQ = [
  { id: '00000000-0000-4000-8100-000000000001', question: '[جای‌گذار] چه شرکت‌هایی می‌توانند در رادار ثبت‌نام کنند؟', answer: '[جای‌گذار] پاسخ این پرسش را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.' },
  { id: '00000000-0000-4000-8100-000000000002', question: '[جای‌گذار] شرکت در دوره‌ها هزینه دارد؟', answer: '[جای‌گذار] پاسخ این پرسش را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.' },
  { id: '00000000-0000-4000-8100-000000000003', question: '[جای‌گذار] مراحل پذیرش چقدر طول می‌کشد؟', answer: '[جای‌گذار] پاسخ این پرسش را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.' },
  { id: '00000000-0000-4000-8100-000000000004', question: '[جای‌گذار] اگر پذیرفته نشویم، می‌توانیم دوباره درخواست بدهیم؟', answer: '[جای‌گذار] پاسخ این پرسش را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.' },
  { id: '00000000-0000-4000-8100-000000000005', question: '[جای‌گذار] حساب کاربری را چطور بسازیم؟', answer: '[جای‌گذار] پاسخ این پرسش را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.' },
  { id: '00000000-0000-4000-8100-000000000006', question: '[جای‌گذار] اگر کد پیامکی نرسید چه کنیم؟', answer: '[جای‌گذار] پاسخ این پرسش را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.' },
].map((f, i) => ({ ...f, category: i < 4 ? '[جای‌گذار] برنامه‌ها و پذیرش' : '[جای‌گذار] حساب کاربری' }));

/** Placeholder News & Blog posts for test/staging only. */
const SEED_ARTICLES = [
  { slug: 'test-news-1', type: 'news' as const, title: '[آزمایشی] عنوان خبر نمونه‌ی اول', excerpt: '[جای‌گذار] خلاصه‌ی خبر که مدیر سایت وارد می‌کند و در فهرست اخبار نمایش داده می‌شود.' },
  { slug: 'test-blog-1', type: 'blog' as const, title: '[آزمایشی] عنوان یادداشت بلاگ نمونه', excerpt: '[جای‌گذار] خلاصه‌ی یادداشت که مدیر سایت وارد می‌کند و در فهرست بلاگ نمایش داده می‌شود.' },
  { slug: 'test-news-2', type: 'news' as const, title: '[آزمایشی] عنوان خبر نمونه‌ی دوم', excerpt: '[جای‌گذار] خلاصه‌ی خبر که مدیر سایت وارد می‌کند.' },
  { slug: 'test-blog-2', type: 'blog' as const, title: '[آزمایشی] عنوان یادداشت دوم بلاگ', excerpt: '[جای‌گذار] خلاصه‌ی یادداشت که مدیر سایت وارد می‌کند.' },
];
const SEED_ARTICLE_BODY = [
  '[جای‌گذار] پاراگراف اول متن. متن کامل هر خبر یا یادداشت را مدیر سایت از بخش «محتوای سایت» وارد می‌کند.',
  '## [جای‌گذار] یک میان‌تیتر',
  '[جای‌گذار] پاراگراف دوم متن، برای دیدن فاصله‌ها و خوانایی در صفحه.',
  '- [جای‌گذار] مورد اول فهرست\n- [جای‌گذار] مورد دوم فهرست\n- [جای‌گذار] مورد سوم فهرست',
  '[جای‌گذار] پاراگراف پایانی متن.',
].join('\n\n');

/** Placeholder public resources for test/staging only; links point inside the site. */
const SEED_RESOURCES = [
  { id: '00000000-0000-4000-8200-000000000001', kind: 'guide' as const, title: '[آزمایشی] راهنمای نمونه', summary: '[جای‌گذار] توضیح کوتاه این منبع از بخش محتوا.', href: '/programs' },
  { id: '00000000-0000-4000-8200-000000000002', kind: 'article' as const, title: '[آزمایشی] مقاله‌ی آموزشی نمونه', summary: '[جای‌گذار] توضیح کوتاه این منبع از بخش محتوا.', href: '/news/test-blog-1' },
  { id: '00000000-0000-4000-8200-000000000003', kind: 'video' as const, title: '[آزمایشی] ویدیوی آموزشی نمونه', summary: '[جای‌گذار] توضیح کوتاه این منبع از بخش محتوا.', href: '/resources' },
  { id: '00000000-0000-4000-8200-000000000004', kind: 'link' as const, title: '[آزمایشی] پیوند مفید نمونه', summary: '[جای‌گذار] توضیح کوتاه این منبع از بخش محتوا.', href: '/faq' },
];

interface SeedUser {
  mobile: string;
  fullName: string;
  roles: Role[];
  staff?: ('coach' | 'mentor' | 'evaluator' | 'council' | 'admin')[];
  profiles?: string[];
  company?: { name: string; level: LifecycleLevel; subStatus: LifecycleSubStatus };
}



export const SEED_USERS: SeedUser[] = [
  { mobile: '09000000001', fullName: 'کاربر آزمایشی شرکت سطح ۱', roles: ['company_member'], company: { name: 'شرکت آزمایشی الف (ثبت‌نام‌شده)', level: 'registered', subStatus: 'active' } },
  { mobile: '09000000002', fullName: 'کاربر آزمایشی شرکت سطح ۲', roles: ['company_member'], company: { name: 'شرکت آزمایشی ب (متقاضی)', level: 'applicant', subStatus: 'active' } },
  { mobile: '09000000003', fullName: 'کاربر آزمایشی شرکت سطح ۳', roles: ['company_member'], company: { name: 'شرکت آزمایشی ج (پذیرفته‌شده)', level: 'accepted', subStatus: 'active' } },
  { mobile: '09000000004', fullName: 'کاربر آزمایشی شرکت فارغ‌التحصیل', roles: ['company_member'], company: { name: 'شرکت آزمایشی د (فارغ‌التحصیل)', level: 'accepted', subStatus: 'graduated' } },
  { mobile: '09000000011', fullName: 'کوچ آزمایشی', roles: ['coach'], staff: ['coach'] },
  { mobile: '09000000012', fullName: 'منتور آزمایشی', roles: ['mentor'], staff: ['mentor'] },
  { mobile: '09000000013', fullName: 'ارزیاب آزمایشی', roles: ['evaluator'], staff: ['evaluator'] },
  // A second council member (open program only), so independent scores can be averaged (5.4).
  { mobile: '09000000015', fullName: 'عضو دوم شورای آزمایشی', roles: ['council'] },
  { mobile: '09000000014', fullName: 'عضو آزمایشی شورای راهبردی', roles: ['council'], staff: ['council'] },
  { mobile: '09000000021', fullName: 'مدیر ارشد آزمایشی', roles: ['super_admin'], staff: ['admin'] },
  { mobile: '09000000022', fullName: 'مدیر مالی آزمایشی', roles: ['admin'], profiles: ['financial_admin'] },
  { mobile: '09000000024', fullName: 'کارشناس پشتیبانی آزمایشی', roles: ['admin'], profiles: ['support_agent'] },
  { mobile: '09000000023', fullName: 'مدیر کاربران آزمایشی', roles: ['admin'], profiles: ['user_manager'] },
  { mobile: '09000000031', fullName: 'کوچ و منتور آزمایشی', roles: ['coach', 'mentor'], staff: ['coach', 'mentor'] },
];

// The normal development seed retains its behavior. Production must pass preflight in a single
// transaction before creating any of these fixtures, and never invokes the CMS section.
async function seedData(prisma: Prisma.TransactionClient, profiles: Map<string, { id: string }>) {

  await prisma.program.upsert({
    where: { id: PROGRAM_ID },
    create: { id: PROGRAM_ID, title: '[آزمایشی] برنامه‌ی شتاب‌دهی نمونه', status: 'ongoing', ...testPublic('sample-acceleration') },
    update: productionDemo ? {} : testPublic('sample-acceleration'),
  });

  const now = Date.now();
  // Keep the upcoming test program visible but do not solicit real applications.
  const callWindow = { applyFrom: productionDemo ? null : new Date(now - 3 * DAY), applyUntil: productionDemo ? null : new Date(now + 30 * DAY), startsOn: new Date(now + 45 * DAY) };
  await prisma.program.upsert({
    where: { id: UPCOMING_PROGRAM_ID },
    create: { id: UPCOMING_PROGRAM_ID, title: '[آزمایشی] دوره‌ی بعدی شتاب‌دهی صادرات', status: 'upcoming', capacity: 30, ...callWindow, ...testPublic('next-export-acceleration') },
    // Dates move with each seed run so the test call for applications stays open.
    update: productionDemo ? {} : { ...callWindow, ...testPublic('next-export-acceleration') },
  });
  await prisma.program.upsert({
    where: { id: COMPLETED_PROGRAM_ID },
    create: { id: COMPLETED_PROGRAM_ID, title: '[آزمایشی] دوره‌ی برگزارشده', status: 'completed', startsOn: new Date('2026-03-21'), endsOn: new Date('2026-09-22'), capacity: 20, ...testPublic('past-cohort') },
    update: productionDemo ? {} : testPublic('past-cohort'),
  });
  await prisma.program.upsert({
    where: { id: DRAFT_PROGRAM_ID },
    create: { id: DRAFT_PROGRAM_ID, title: '[آزمایشی] پیش‌نویس برنامه‌ی تازه', summary: '[جای‌گذار] برنامه‌ای که هنوز در حال ساخت است.', status: 'draft' },
    update: {},
  });

  // Test application form on the open test call. Admin changes made later in the panel are kept.
  await prisma.formTemplate.upsert({
    where: { id: APPLICATION_TEMPLATE_ID },
    create: { id: APPLICATION_TEMPLATE_ID, name: '[آزمایشی] فرم درخواست پذیرش', purpose: 'application', description: '[جای‌گذار] فرم نمونه برای آزمایش؛ فرم واقعی را مدیر می‌سازد.', draft: TEST_APPLICATION_FORM },
    update: {},
  });
  await prisma.formVersion.upsert({
    where: { id: APPLICATION_VERSION_ID },
    create: { id: APPLICATION_VERSION_ID, templateId: APPLICATION_TEMPLATE_ID, number: 1, definition: TEST_APPLICATION_FORM, note: 'نسخه‌ی آزمایشی' },
    update: {},
  });
  await prisma.admissionStage.createMany({
    data: defaultStages().map((st) => ({ programId: UPCOMING_PROGRAM_ID, kind: st.kind, enabled: st.enabled, evaluatorRole: st.evaluatorRole, formVersionId: st.kind === 'application' ? APPLICATION_VERSION_ID : null })),
    skipDuplicates: true,
  });
  await prisma.admissionStage.updateMany({ where: { programId: UPCOMING_PROGRAM_ID, kind: 'application', formVersionId: null }, data: { formVersionId: APPLICATION_VERSION_ID } });
  for (const t of [
    { templateId: CV_TEMPLATE_ID, versionId: CV_VERSION_ID, name: '[آزمایشی] فرم بررسی رزومه', purpose: 'cv_review' as const, definition: TEST_CV_FORM, stage: 'cv_review' as const, passScore: 3 },
    { templateId: INTERVIEW_TEMPLATE_ID, versionId: INTERVIEW_VERSION_ID, name: '[آزمایشی] فرم مصاحبه‌ی اولیه', purpose: 'interview' as const, definition: TEST_INTERVIEW_FORM, stage: 'initial_interview' as const, passScore: null },
    { templateId: LANGUAGE_TEMPLATE_ID, versionId: LANGUAGE_VERSION_ID, name: '[آزمایشی] فرم ارزیابی زبان', purpose: 'language' as const, definition: TEST_LANGUAGE_FORM, stage: 'language' as const, passScore: 3 },
    { templateId: BUSINESS_TEMPLATE_ID, versionId: BUSINESS_VERSION_ID, name: '[آزمایشی] فرم ارزیابی دانش کسب‌وکار', purpose: 'business_knowledge' as const, definition: TEST_BUSINESS_FORM, stage: 'business_knowledge' as const, passScore: 3 },
  ]) {
    await prisma.formTemplate.upsert({
      where: { id: t.templateId },
      create: { id: t.templateId, name: t.name, purpose: t.purpose, description: '[جای‌گذار] فرم نمونه برای آزمایش؛ فرم واقعی را مدیر می‌سازد.', draft: t.definition },
      update: {},
    });
    await prisma.formVersion.upsert({
      where: { id: t.versionId },
      create: { id: t.versionId, templateId: t.templateId, number: 1, definition: t.definition, note: 'نسخه‌ی آزمایشی' },
      update: {},
    });
    // Only fills a stage the admin has not configured yet.
    await prisma.admissionStage.updateMany({ where: { programId: UPCOMING_PROGRAM_ID, kind: t.stage, formVersionId: null }, data: { formVersionId: t.versionId, passScore: t.passScore, enabled: true } });
  }

  await prisma.formTemplate.upsert({
    where: { id: COUNCIL_TEMPLATE_ID },
    create: { id: COUNCIL_TEMPLATE_ID, name: '[آزمایشی] فرم ارزیابی نهایی شورا', purpose: 'council', description: '[جای‌گذار] فرم نمونه برای آزمایش؛ فرم واقعی را مدیر می‌سازد.', draft: TEST_COUNCIL_FORM },
    update: {},
  });
  await prisma.formVersion.upsert({
    where: { id: COUNCIL_VERSION_ID },
    create: { id: COUNCIL_VERSION_ID, templateId: COUNCIL_TEMPLATE_ID, number: 1, definition: TEST_COUNCIL_FORM, note: 'نسخه‌ی آزمایشی' },
    update: {},
  });
  await prisma.admissionStage.updateMany({ where: { programId: UPCOMING_PROGRAM_ID, kind: 'council', formVersionId: null }, data: { formVersionId: COUNCIL_VERSION_ID, acceptScore: 4, conditionalScore: 3 } });

  await prisma.formTemplate.upsert({
    where: { id: REPORT_TEMPLATE_ID },
    create: { id: REPORT_TEMPLATE_ID, name: '[آزمایشی] فرم گزارش ماهانه‌ی شرکت', purpose: 'company_report', description: '[جای‌گذار] فرم نمونه برای آزمایش؛ فرم واقعی را مدیر می‌سازد.', draft: TEST_REPORT_FORM },
    update: {},
  });
  await prisma.formVersion.upsert({
    where: { id: REPORT_VERSION_ID },
    create: { id: REPORT_VERSION_ID, templateId: REPORT_TEMPLATE_ID, number: 1, definition: TEST_REPORT_FORM, note: 'نسخه‌ی آزمایشی' },
    update: {},
  });

  await prisma.formTemplate.upsert({
    where: { id: PROJECT_TEMPLATE_ID },
    create: { id: PROJECT_TEMPLATE_ID, name: '[آزمایشی] فرم ارزیابی پروژه و عملکرد', purpose: 'project_evaluation', description: '[جای‌گذار] فرم نمونه برای آزمایش؛ فرم واقعی را مدیر می‌سازد.', draft: TEST_PROJECT_FORM },
    update: {},
  });
  await prisma.formVersion.upsert({
    where: { id: PROJECT_VERSION_ID },
    create: { id: PROJECT_VERSION_ID, templateId: PROJECT_TEMPLATE_ID, number: 1, definition: TEST_PROJECT_FORM, note: 'نسخه‌ی آزمایشی' },
    update: {},
  });

  if (!productionDemo) {
    for (const [i, f] of SEED_FAQ.entries()) {
      await prisma.faqItem.upsert({
        where: { id: f.id },
        create: { ...f, sortOrder: i, published: true, showOnHome: i < 4 },
        update: { category: f.category },
      });
    }

    for (const [i, a] of SEED_ARTICLES.entries()) {
      const publishedAt = new Date(now - (i + 1) * 6 * DAY);
      await prisma.article.upsert({
        where: { slug: a.slug },
        create: { ...a, body: SEED_ARTICLE_BODY, status: 'published', publishedAt },
        update: {},
      });
    }
    // A draft that must never appear on the public site.
    await prisma.article.upsert({
      where: { slug: 'test-draft' },
      create: { slug: 'test-draft', type: 'news', title: '[آزمایشی] پیش‌نویس منتشرنشده', excerpt: 'نباید دیده شود.', body: 'نباید دیده شود.', status: 'draft' },
      update: {},
    });

    for (const [i, r] of SEED_RESOURCES.entries()) {
      await prisma.publicResource.upsert({
        where: { id: r.id },
        create: { ...r, sortOrder: i, status: 'published', publishedAt: new Date(now - i * DAY) },
        update: {},
      });
    }
  }

  for (const u of SEED_USERS) {
    const user = await prisma.user.upsert({
      where: { mobile: demoMobile(u.mobile) },
      create: { mobile: demoMobile(u.mobile), fullName: u.fullName, status: productionDemo ? 'inactive' : 'active', preference: { create: {} } },
      update: productionDemo ? {} : { fullName: u.fullName },
    });
    for (const role of u.roles) {
      const exists = await prisma.roleAssignment.findFirst({ where: { userId: user.id, role, scopeType: 'platform', scopeId: null } });
      if (!exists) await prisma.roleAssignment.create({ data: { userId: user.id, role } });
    }
    for (const staffRole of u.staff ?? []) {
      await prisma.programStaff.upsert({
        where: { programId_userId_staffRole: { programId: PROGRAM_ID, userId: user.id, staffRole } },
        create: { programId: PROGRAM_ID, userId: user.id, staffRole },
        update: {},
      });
    }
    // The plain test coach, mentor and evaluator also staff the open program, so test applications reach them (P-37, P-39).
    const upcomingRole = ({ '09000000011': 'coach', '09000000012': 'mentor', '09000000013': 'evaluator', '09000000014': 'council', '09000000015': 'council' } as const)[u.mobile as '09000000011'];
    if (upcomingRole) {
      await prisma.programStaff.upsert({
        where: { programId_userId_staffRole: { programId: UPCOMING_PROGRAM_ID, userId: user.id, staffRole: upcomingRole } },
        create: { programId: UPCOMING_PROGRAM_ID, userId: user.id, staffRole: upcomingRole },
        update: {},
      });
    }
    if (u.roles.includes('super_admin')) {
      for (const programId of [UPCOMING_PROGRAM_ID, COMPLETED_PROGRAM_ID, DRAFT_PROGRAM_ID]) {
        await prisma.programStaff.upsert({
          where: { programId_userId_staffRole: { programId, userId: user.id, staffRole: 'admin' } },
          create: { programId, userId: user.id, staffRole: 'admin' },
          update: {},
        });
      }
    }
    for (const key of u.profiles ?? []) {
      const profile = profiles.get(key);
      if (!profile) continue;
      await prisma.adminPermissionGrant.upsert({
        where: { userId_profileId: { userId: user.id, profileId: profile.id } },
        create: { userId: user.id, profileId: profile.id },
        update: {},
      });
    }
    if (u.company) {
      const member = await prisma.companyMember.findFirst({ where: { userId: user.id }, include: { company: true } });
      const company = member?.company ?? (await prisma.company.create({ data: { name: u.company.name } }));
      if (!member) await prisma.companyMember.create({ data: { companyId: company.id, userId: user.id, memberRole: 'owner' } });
      await prisma.enrollment.upsert({
        where: { companyId_programId: { companyId: company.id, programId: PROGRAM_ID } },
        create: {
          companyId: company.id,
          programId: PROGRAM_ID,
          level: u.company.level,
          subStatus: u.company.subStatus,
          graduatedAt: u.company.subStatus === 'graduated' ? new Date() : null,
          history: { create: { toState: `${u.company.level}:${u.company.subStatus}`, reason: 'seed' } },
        },
        update: productionDemo ? {} : { level: u.company.level, subStatus: u.company.subStatus },
      });
    }
  }

  const coach = await prisma.user.findUniqueOrThrow({ where: { mobile: demoMobile('09000000011') } });
  const tagged = await prisma.enrollment.findMany({ where: { programId: PROGRAM_ID, level: 'accepted' } });
  for (const e of tagged) {
    const has = await prisma.coachAssignment.findFirst({ where: { enrollmentId: e.id, coachUserId: coach.id, untilAt: null } });
    if (!has) await prisma.coachAssignment.create({ data: { enrollmentId: e.id, coachUserId: coach.id } });
  }

}

async function main() {
  if (!productionDemo) {
    if (production) throw new Error('Full development seed is forbidden in Production');
    await seedData(client, await applyBaseline(client));
    console.log(`Seeded ${SEED_USERS.length} test users.`);
    return;
  }
  if (process.env.APP_ENV !== 'production' || process.env.SEED_PRODUCTION_DEMO_ON_START !== 'true') {
    throw new Error('Production demo import requires APP_ENV=production and SEED_PRODUCTION_DEMO_ON_START=true');
  }

  const imported = await client.$transaction(async (prisma) => {
    // Serialize the one-time import across API replicas. All fixture records and the marker commit together.
    await prisma.$queryRaw`SELECT pg_advisory_xact_lock(90120401)::text AS locked`;
    if (await prisma.auditLog.findFirst({ where: { action: DEMO_IMPORT_ACTION }, select: { id: true } })) return false;

    const programIds = [PROGRAM_ID, UPCOMING_PROGRAM_ID, COMPLETED_PROGRAM_ID, DRAFT_PROGRAM_ID];
    const templateIds = [APPLICATION_TEMPLATE_ID, CV_TEMPLATE_ID, INTERVIEW_TEMPLATE_ID, LANGUAGE_TEMPLATE_ID, BUSINESS_TEMPLATE_ID, COUNCIL_TEMPLATE_ID, REPORT_TEMPLATE_ID, PROJECT_TEMPLATE_ID];
    const versionIds = [APPLICATION_VERSION_ID, CV_VERSION_ID, INTERVIEW_VERSION_ID, LANGUAGE_VERSION_ID, BUSINESS_VERSION_ID, COUNCIL_VERSION_ID, REPORT_VERSION_ID, PROJECT_VERSION_ID];
    const [existingPrograms, existingTemplates, existingVersions, existingUsers] = await Promise.all([
      prisma.program.count({ where: { OR: [{ id: { in: programIds } }, { slug: { in: ['sample-acceleration', 'next-export-acceleration', 'past-cohort'] } }] } }),
      prisma.formTemplate.count({ where: { id: { in: templateIds } } }),
      prisma.formVersion.count({ where: { id: { in: versionIds } } }),
      prisma.user.count({ where: { mobile: { in: SEED_USERS.map(u => demoMobile(u.mobile)) } } }),
    ]);
    if (existingPrograms || existingTemplates || existingVersions || existingUsers) {
      throw new Error('Production demo import cancelled: fixture identifiers already exist; no records changed');
    }
    // Never let an inactive demonstration administrator become the only bootstrap admin.
    const realAdmins = await prisma.roleAssignment.findMany({
      where: { role: 'super_admin', user: { status: 'active' } },
      select: { user: { select: { mobile: true } } },
    });
    if (!realAdmins.some(a => normalizeMobile(a.user.mobile) !== null)) {
      throw new Error('Production demo import cancelled: an active real super admin is required');
    }
    const profiles = new Map<string, { id: string }>();
    for (const p of await prisma.permissionProfile.findMany({ select: { key: true, id: true } })) {
      if (p.key) profiles.set(p.key, { id: p.id });
    }
    if (SEED_USERS.some(u => u.profiles?.some(key => !profiles.has(key)))) {
      throw new Error('Production demo import cancelled: baseline permission profiles missing');
    }
    await seedData(prisma, profiles);
    await prisma.auditLog.create({ data: {
      action: DEMO_IMPORT_ACTION, entityType: 'system', data: { users: SEED_USERS.length, companies: 4, programs: 4, forms: 8 },
    } });
    return true;
  }, { timeout: 60_000 });
  console.log(imported ? 'Production demo data imported: 14 inactive users, 4 companies, 4 programs, 8 forms.' : 'Production demo data already imported; nothing changed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.$disconnect());
