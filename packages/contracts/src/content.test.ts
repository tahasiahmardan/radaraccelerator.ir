import { describe, expect, it } from 'vitest';
import { DEFAULT_HOME_CONTENT, homeContentSchema } from './content.js';

describe('home content schema', () => {
  it('accepts the default content', () => {
    expect(homeContentSchema.safeParse(DEFAULT_HOME_CONTENT).success).toBe(true);
  });
  it('keeps old home versions and validates responsive journey images', () => {
    const home = DEFAULT_HOME_CONTENT;
    const steps = home.journey.steps;
    expect(homeContentSchema.parse(home).journey.steps).toEqual(steps);
    const desktopFileId = 'c5760163-28bd-47ea-be39-2bf23da066ae';
    const mobileFileId = '56541c38-9107-4f85-87dc-e76061f4e691';
    const valid = { title: home.journey.title, desktopFileId, alt: 'از ثبت‌نام تا بازار هدف' };
    const accepts = (journey: unknown) => homeContentSchema.safeParse({ ...home, journey }).success;
    expect(accepts(valid)).toBe(true);
    expect(accepts({ ...valid, mobileFileId })).toBe(true);
    expect(accepts({ ...valid, desktopFileId: null, mobileFileId })).toBe(false);
    expect(accepts({ ...valid, alt: '   ' })).toBe(false);
    expect(accepts({ ...valid, desktopFileId: 'https://example.com/file.jpg' })).toBe(false);
    expect(accepts({ ...valid, desktopFileId: null, mobileFileId: null, alt: null })).toBe(true);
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
