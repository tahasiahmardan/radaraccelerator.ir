import { BRAND_FONT_WEIGHTS, CUSTOM_BRAND_FONT, staticBrandFontWeights, type BrandTokens } from '@radar/contracts';

const HEX = /^#[0-9a-fA-F]{6}$/;
const FONT = /^[\p{L}\p{N} _-]{1,40}$/u;

/**
 * Turns Admin brand settings into CSS variables. Values are validated so a bad setting can never
 * inject CSS; anything invalid falls back to tokens.css.
 */
export function brandCss(tokens: BrandTokens | null): string {
  if (!tokens) return '';
  const vars: [string, string | undefined][] = [
    ['--brand-primary', tokens.primary],
    ['--brand-primary-text', tokens.primaryText],
    ['--brand-link', tokens.link],
    ['--brand-accent', tokens.accent],
    ['--brand-accent-text', tokens.accentText],
    ['--brand-ink', tokens.ink],
    ['--brand-bg', tokens.background],
  ];
  const lines = vars.filter(([, v]) => v && HEX.test(v)).map(([k, v]) => `${k}:${v}`);
  const custom = tokens.customFont;
  const faceRule = (id: string, weight: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? `@font-face{font-family:'RadarCustom';src:url('/api/branding/font/${id}');font-style:normal;font-weight:${weight};font-display:swap}` : '';
  const weights = custom ? staticBrandFontWeights(custom) : {};
  const face = !custom ? '' : custom.variable === true ? faceRule(custom.id, '100 900')
    : BRAND_FONT_WEIGHTS.map(weight => weights[weight] ? faceRule(weights[weight]!.id, weight) : '').join('');
  if (tokens.fontFamily === CUSTOM_BRAND_FONT) {
    if (face) lines.push("--brand-font:'RadarCustom','Vazirmatn Variable','Vazirmatn'");
  } else if (tokens.fontFamily && FONT.test(tokens.fontFamily)) {
    lines.push(`--brand-font:'${tokens.fontFamily} Variable','${tokens.fontFamily}'`);
  }
  return face + (lines.length ? `:root{${lines.join(';')}}` : '');
}
