import { CUSTOM_BRAND_FONT, type BrandTokens } from '@radar/contracts';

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
  let face = '';
  if (custom && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(custom.id)) {
      face = `@font-face{font-family:'RadarCustom';src:url('/api/branding/font/${custom.id}');font-style:normal;font-weight:${custom.variable === true ? '100 900' : '400'};font-display:swap}`;
  }
  if (tokens.fontFamily === CUSTOM_BRAND_FONT) {
    if (face) lines.push("--brand-font:'RadarCustom','Vazirmatn Variable','Vazirmatn'");
  } else if (tokens.fontFamily && FONT.test(tokens.fontFamily)) {
    lines.push(`--brand-font:'${tokens.fontFamily} Variable','${tokens.fontFamily}'`);
  }
  return face + (lines.length ? `:root{${lines.join(';')}}` : '');
}
