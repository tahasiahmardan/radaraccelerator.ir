import '@fontsource-variable/vazirmatn';
import { safeBrandLogoUrl } from '@radar/contracts';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { brandCss } from '@/lib/brand';
import { getBranding, getMe } from '@/lib/server-api';
import { cookies } from 'next/headers';

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBranding();
  const name = brand?.name ?? 'رادار';
  const symbol = safeBrandLogoUrl(brand?.logo?.symbol);
  return {
    title: { default: `${name} | ${brand?.tagline ?? ''}`, template: `%s | ${name}` },
    description: brand?.tagline,
    ...(symbol ? { icons: { icon: symbol } } : {}),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAF9F6' },
    { media: '(prefers-color-scheme: dark)', color: '#0E1416' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [brand, me, jar] = await Promise.all([getBranding(), getMe().catch(() => null), cookies()]);
  // Signed-in users get their saved preference; visitors get their last choice or the system theme.
  const theme = me?.preferences.theme ?? jar.get('radar_theme')?.value ?? 'system';
  return (
    <html
      lang="fa"
      dir="rtl"
      data-theme={['light', 'dark', 'system'].includes(theme) ? theme : 'system'}
      data-density={me?.preferences.density ?? 'comfortable'}
      data-font-size={me?.preferences.fontSize ?? 'normal'}
      suppressHydrationWarning
    >
      <head>{brandCss(brand) ? <style id="brand-tokens">{brandCss(brand)}</style> : null}</head>
      <body>{children}</body>
    </html>
  );
}
