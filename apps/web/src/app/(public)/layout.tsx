import { WORKSPACE_BASE_PATH } from '@radar/contracts';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { getBranding, getMe, getPageBlock } from '@/lib/server-api';

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [brand, me, jar, site, contact] = await Promise.all([getBranding(), getMe().catch(() => null), cookies(), getPageBlock('site'), getPageBlock('contact')]);
  const b = { name: brand?.name ?? 'رادار', tagline: brand?.tagline ?? '', logo: brand?.logo };
  const home = me?.workspaces[0];
  const theme = (me?.preferences.theme ?? jar.get('radar_theme')?.value ?? 'system') as 'light' | 'dark' | 'system';
  return (
    <>
      <SiteHeader brand={b} signedInHref={home ? WORKSPACE_BASE_PATH[home] : null} />
      <main data-site-icons id="main">{children}</main>
      <SiteFooter brand={b} theme={theme} signedIn={!!me} site={site} contact={contact} />
    </>
  );
}
