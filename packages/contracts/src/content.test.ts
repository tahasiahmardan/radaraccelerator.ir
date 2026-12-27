import { describe, expect, it } from 'vitest';
import { DEFAULT_HOME_CONTENT, homeContentSchema } from './content.js';

describe('home content schema', () => {
  it('accepts the default content', () => {
    expect(homeContentSchema.safeParse(DEFAULT_HOME_CONTENT).success).toBe(true);
  });
  it('reads legacy versions without publishing artwork or losing custom steps', () => {
    const home = DEFAULT_HOME_CONTENT;
    const parse = (journey: unknown) => homeContentSchema.parse({ ...home, journey }).journey;
    const title = 'مسیر صادرات';
    expect(parse({ title, desktopFileId: 'c5760163-28bd-47ea-be39-2bf23da066ae', alt: 'مسیر' }))
      .toEqual({ title, steps: home.journey.steps });
    const old = [
      { title: 'ثبت‌نام و تکمیل پروفایل', text: `[جای‌گذار] توضیح کوتاه مرحله.` },
      { title: 'درخواست و ارزیابی', text: `[جای‌گذار] توضیح کوتاه مرحله.` },
      { title: 'شتاب‌دهی با کوچ و منتور', text: `[جای‌گذار] توضیح کوتاه مرحله.` },
      { title: 'ورود به بازار هدف', text: `[جای‌گذار] توضیح کوتاه مرحله.` },
    ];
    expect(parse({ title, steps: old }).steps).toEqual(home.journey.steps);
    old[0]!.title = 'عنوان اختصاصی';
    expect(parse({ title, steps: old }).steps[0]!.title).toBe('عنوان اختصاصی');
    const steps = [{ title: 'اول', text: 'توضیح اول' }, { title: 'دوم', text: 'توضیح دوم' }];
    const upgraded = parse({ title, steps });
    expect(upgraded.steps).toEqual([{ ...steps[0], icon: 'contact' }, { ...steps[1], icon: 'assessment' }]);
    expect(parse(upgraded)).toEqual(upgraded);
  });

  it('validates journey icons, copy and the two to six step limit', () => {
    const { journey } = DEFAULT_HOME_CONTENT;
    const step = { ...journey.steps[0]!, icon: 'target' };
    const accepts = (steps: unknown[]) => homeContentSchema.safeParse({ ...DEFAULT_HOME_CONTENT, journey: { ...journey, steps } }).success;
    expect(accepts([step, step])).toBe(true);
    expect(accepts(Array(6).fill(step))).toBe(true);
    expect(accepts([step])).toBe(false);
    expect(accepts(Array(7).fill(step))).toBe(false);
    expect(accepts([step, { ...step, icon: 'unknown' }])).toBe(false);
    expect(accepts([step, { ...step, text: '  ' }])).toBe(false);
    expect(accepts([step, { ...step, title: 'x'.repeat(51) }])).toBe(false);
  });

  it('rejects unsafe links', () => {
    for (const href of ['javascript:alert(1)', '//evil.example', 'http://plain.example', ' ']) {
      const c = structuredClone(DEFAULT_HOME_CONTENT);
      c.hero.primaryCta.href = href;
      expect(homeContentSchema.safeParse(c).success, href).toBe(false);
    }
  });
  it('accepts internal paths and https links', () => {
    for (const href of ['/programs', '/register?from=home', 'https://example.org/page']) {
      const c = structuredClone(DEFAULT_HOME_CONTENT);
      c.hero.primaryCta.href = href;
      expect(homeContentSchema.safeParse(c).success, href).toBe(true);
    }
  });
  it('limits the number of offerings and requires text', () => {
    const c = structuredClone(DEFAULT_HOME_CONTENT);
    c.offerings.items = [...c.offerings.items, ...c.offerings.items];
    expect(homeContentSchema.safeParse(c).success).toBe(false);
    const d = structuredClone(DEFAULT_HOME_CONTENT);
    d.hero.title = '   ';
    expect(homeContentSchema.safeParse(d).success).toBe(false);
  });
});

describe('program public info', () => {
  it('accepts empty info and valid slugs', async () => {
    const { programPublicInfoSchema, EMPTY_PROGRAM_PUBLIC_INFO, PROGRAM_SLUG } = await import('./programs.js');
    expect(programPublicInfoSchema.parse(EMPTY_PROGRAM_PUBLIC_INFO)).toEqual(EMPTY_PROGRAM_PUBLIC_INFO);
    expect(PROGRAM_SLUG.test('export-acceleration-2027')).toBe(true);
    for (const bad of ['Export', 'a--b', '-a', 'a b', 'برنامه']) expect(PROGRAM_SLUG.test(bad)).toBe(false);
  });
  it('limits eligibility to ten non-empty lines', async () => {
    const { programPublicInfoSchema } = await import('./programs.js');
    expect(programPublicInfoSchema.safeParse({ description: null, eligibility: Array(11).fill('x') }).success).toBe(false);
    expect(programPublicInfoSchema.safeParse({ description: null, eligibility: ['  '] }).success).toBe(false);
  });
});

describe('page blocks', () => {
  it('every default parses with its schema', async () => {
    const { PAGE_BLOCKS, DEFAULT_PAGE_BLOCKS } = await import('./pages.js');
    for (const key of Object.keys(PAGE_BLOCKS) as (keyof typeof PAGE_BLOCKS)[]) {
      expect(PAGE_BLOCKS[key].safeParse(DEFAULT_PAGE_BLOCKS[key]).success, key).toBe(true);
    }
  });
  it('contact facts are never invented by default, and only safe links are accepted', async () => {
    const { contactContentSchema, DEFAULT_PAGE_BLOCKS } = await import('./pages.js');
    const c = DEFAULT_PAGE_BLOCKS.contact;
    expect([c.address, c.phone, c.email, c.hours, c.mapUrl]).toEqual([null, null, null, null, null]);
    expect(contactContentSchema.safeParse({ ...c, mapUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(contactContentSchema.safeParse({ ...c, email: 'not-an-email' }).success).toBe(false);
  });
});
