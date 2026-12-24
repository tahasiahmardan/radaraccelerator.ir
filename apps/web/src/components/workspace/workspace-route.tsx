import { WORKSPACE_BASE_PATH, type AccessState, type WorkspaceKey } from '@radar/contracts';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { formatJalaliDate } from '@/lib/format';
import { getBranding, getCompanyDashboard, getMe, getNavigation } from '@/lib/server-api';
import { DashboardIntro } from './dashboard-intro';
import { GatePage, type NextStep } from './gate-page';
import { ModulePlaceholder } from './module-placeholder';
import { WorkspaceShell } from './shell';

/** Shared layout for the five signed-in workspaces. Access comes only from the API's capability engine. */
export async function WorkspaceLayout({ ws, children }: { ws: WorkspaceKey; children: ReactNode }) {
  const me = await getMe();
  if (!me) redirect(`/login?next=${encodeURIComponent(WORKSPACE_BASE_PATH[ws])}`);
  if (!me.workspaces.includes(ws)) {
    const home = me.workspaces[0];
    redirect(home ? WORKSPACE_BASE_PATH[home] : "/login");
  }
  const [nav, brand] = await Promise.all([getNavigation(ws), getBranding()]);
  return (
    <WorkspaceShell me={me} nav={nav} brand={{ name: brand?.name ?? 'رادار', tagline: brand?.tagline ?? '', logo: brand?.logo }} today={formatJalaliDate(new Date())}>
      {children}
    </WorkspaceShell>
  );
}

export async function WorkspacePage({ ws, slug }: { ws: WorkspaceKey; slug: string[] | undefined }) {
  const base = WORKSPACE_BASE_PATH[ws];
  const path = slug?.length ? `${base}/${slug.join('/')}` : base;
  const [me, nav] = await Promise.all([getMe(), getNavigation(ws)]);
  if (!me) redirect('/login');

  // Longest nav item whose href is the path or a parent of it.
  const item = [...nav.items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => path === i.href || path.startsWith(`${i.href}/`));
  if (!item) {
    if (path === base && nav.items[0]) redirect(nav.items[0].href);
    notFound();
  }
  if (item === nav.items[0] && path === item.href) return <DashboardIntro me={me} nav={nav} />;
  if (item.state === 'preview' || item.state === 'locked' || item.state === 'archived') {
    return <GatePage item={item} next={ws === 'company' ? await companyNextStep() : null} />;
  }
  return <ModulePlaceholder item={item} />;
}

/**
 * For real module pages: the nav item must be active for this user (the same engine the API uses),
 * otherwise the page does not exist for them. Returns the signed-in user.
 */
export async function requireModule(ws: WorkspaceKey, navKey: string, allow: readonly AccessState[] = ['active']) {
  const [me, nav] = await Promise.all([getMe(), getNavigation(ws)]);
  if (!me) redirect('/login');
  const item = nav.items.find((i) => i.key === navKey);
  if (!item || !allow.includes(item.state)) notFound();
  return { me, item, nav };
}

/**
 * The company's actual next step (Company spec §15.B–C: the CTA goes to the next incomplete step, not the
 * dashboard). Taken from the dashboard's own step list; the optional team step is never "the" next step.
 */
export async function companyNextStep(): Promise<NextStep | null> {
  const dash = await getCompanyDashboard().catch(() => null);
  const step = dash?.steps.find((s) => !s.done && s.cta && s.key !== 'team');
  return step?.cta ? { title: step.title, text: step.text, cta: step.cta } : null;
}
