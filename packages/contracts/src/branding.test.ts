import { describe, expect, it } from 'vitest';
import { BRAND_LOGO_SLOTS, BRAND_LOGO_VARIANTS, DARK_LOGO_SLOTS, DEFAULT_BRAND_TOKENS, brandLogoPair, brandLogoUrl, type BrandLogos } from './branding.js';

describe('themed logos', () => {
  const light = brandLogoUrl('11111111-1111-4111-a111-111111111111');
  const dark = brandLogoUrl('22222222-2222-4222-a222-222222222222');

  it('accepts distinct, independent light and dark uploads for every placement', () => {
    expect(new Set(BRAND_LOGO_SLOTS).size).toBe(8);
    for (const variant of BRAND_LOGO_VARIANTS) {
      const key = DARK_LOGO_SLOTS[variant];
      const logos: BrandLogos = { ...DEFAULT_BRAND_TOKENS.logo, [variant]: light, [key]: dark };
      expect(brandLogoPair(logos, variant)).toEqual({ light, dark });
      expect(brandLogoPair({ ...logos, [key]: null }, variant)).toEqual({ light, dark: light });
      expect(brandLogoPair({ ...logos, [variant]: null }, variant)).toEqual({ light: dark, dark });
    }
  });

  it('preserves legacy uploads, rejects external paths and never substitutes an unrelated placement', () => {
    const legacy = { ...DEFAULT_BRAND_TOKENS.logo, horizontal: light };
    expect(brandLogoPair(legacy, 'horizontal')).toEqual({ light, dark: light });
    expect(brandLogoPair({ ...legacy, horizontalDark: 'https://example.com/image' }, 'horizontal')).toEqual({ light, dark: light });
    expect(brandLogoPair(legacy, 'symbol')).toBeNull();
    expect(brandLogoPair(undefined, 'horizontal')).toBeNull();
  });
});
