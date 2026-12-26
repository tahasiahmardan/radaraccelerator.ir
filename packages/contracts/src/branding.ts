// The original keys remain the light assets, so existing JSON needs no migration.
export const BRAND_LOGO_VARIANTS = ['horizontal', 'vertical', 'logotype', 'symbol'] as const;
export type BrandLogoVariant = (typeof BRAND_LOGO_VARIANTS)[number];
export const DARK_LOGO_SLOTS = {
  horizontal: 'horizontalDark',
  vertical: 'verticalDark',
  logotype: 'logotypeDark',
  symbol: 'symbolDark',
} as const;
export const BRAND_LOGO_SLOTS = [...BRAND_LOGO_VARIANTS, ...Object.values(DARK_LOGO_SLOTS)] as const;
export type BrandLogoSlot = (typeof BRAND_LOGO_SLOTS)[number];
export type BrandLogos = Record<BrandLogoVariant, string | null> & Partial<Record<(typeof DARK_LOGO_SLOTS)[BrandLogoVariant], string | null>>;
export const BRAND_LOGO_MAX_MB = 2;

export function brandLogoUrl(id: string): string {
  return `/api/branding/logo/${id}`;
}

/** Only server-generated, same-origin brand asset paths may be rendered. */
export function safeBrandLogoUrl(value: string | null | undefined): string | null {
  return value && /^\/api\/branding\/logo\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value) ? value : null;
}

/** Reuse the other theme's file for this placement before trying a different layout. */
export function brandLogoPair(logos: BrandLogos | undefined, variant: BrandLogoVariant) {
  const light = safeBrandLogoUrl(logos?.[variant]);
  const dark = safeBrandLogoUrl(logos?.[DARK_LOGO_SLOTS[variant]]);
  if (!light) return dark ? { light: dark, dark } : null;
  return { light, dark: dark ?? light };
}

export const CUSTOM_BRAND_FONT = 'RadarCustom' as const;
export const BRAND_FONT_MAX_MB = 2;
export const BRAND_FONT_MIMES = ['font/woff2', 'font/woff', 'font/ttf', 'font/otf'] as const;
export const BRAND_FONT_WEIGHTS = ['100', '200', '300', '400', '500', '600', '700', '800', '900'] as const;
export type BrandFontWeight = (typeof BRAND_FONT_WEIGHTS)[number];
export interface BrandFontFile {
  id: string;
  name: string;
}
export interface BrandFontAsset extends BrandFontFile {
  variable: boolean;
  /** Static faces of the same family. Legacy single static uploads are Regular (400). */
  weights?: Partial<Record<BrandFontWeight, BrandFontFile>>;
}
export function staticBrandFontWeights(font: BrandFontAsset): Partial<Record<BrandFontWeight, BrandFontFile>> {
  return font.variable ? {} : font.weights ?? { '400': { id: font.id, name: font.name } };
}

/** Brand tokens editable by Admin (Brand & Appearance settings). Never hardcode these in UI code. */
export interface BrandTokens {
  primary: string;
  primaryText: string;
  link: string;
  accent: string;
  accentText: string;
  ink: string;
  background: string;
  fontFamily: string;
  customFont?: BrandFontAsset;
  logo: BrandLogos;
  name: string;
  tagline: string;
}

/** The approved brand (brandbook + D-04). Used until Admin saves brand settings. */
export const DEFAULT_BRAND_TOKENS: BrandTokens = {
  primary: '#35BDD1',
  primaryText: '#000000',
  link: '#0C7685',
  accent: '#FFA62F',
  accentText: '#000000',
  ink: '#000000',
  background: '#FAF9F6',
  fontFamily: 'Vazirmatn',
  logo: { horizontal: null, vertical: null, logotype: null, symbol: null },
  name: 'رادار',
  tagline: 'شتابدهنده آنلاین اتاق بازرگانی اصفهان',
};
