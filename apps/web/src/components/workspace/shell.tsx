'use client';

import { WORKSPACE_LABEL, type BrandTokens, type Me, type WorkspaceNavigation } from '@radar/contracts';
import { cn } from '@radar/ui';
import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from '../logo';
import { NotificationBell } from '../notifications/bell';
import { ThemeToggle } from '../theme-toggle';
import { SidebarNav } from './sidebar-nav';
import { UserMenu } from './user-menu';

interface Props {
  me: Me;
  nav: WorkspaceNavigation;
  brand: { name: string; tagline: string; logo?: BrandTokens['logo'] };
  today: string;
  children: ReactNode;
}

export function WorkspaceShell({ me, nav, brand, today, children }: Props) {
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
  }, [drawer]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="relative flex h-[var(--header-h)] shrink-0 items-center justify-center px-11 lg:px-5">
        <Logo name={brand.name} tagline={brand.tagline} logos={brand.logo} className="min-w-0 shrink" />
        <button type="button" className="absolute end-1 grid size-10 place-items-center rounded-control transition-colors duration-300 hover:bg-surface-2 lg:hidden" onClick={() => setDrawer(false)} aria-label="بستن منو">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="px-5 pb-3 pt-2">
        <div className="text-xs font-medium text-muted">{WORKSPACE_LABEL[nav.workspace]}</div>
        {nav.program ? <div className="mt-0.5 truncate text-sm font-semibold text-text-strong">{nav.program.title}</div> : null}
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-6">
        <SidebarNav items={nav.items} />
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">
        پرش به محتوای اصلی
      </a>

      {/* Desktop sidebar */}
      <aside aria-label="منوی اصلی" className="fixed inset-y-0 start-0 z-30 hidden w-[var(--sidebar-w)] print:!hidden border-e border-border bg-surface lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      <div className={cn('fixed inset-0 z-40 lg:hidden print:hidden', drawer ? 'visible' : 'invisible')} aria-hidden={!drawer}>
        <div className={cn('absolute inset-0 bg-black/40 transition-opacity duration-200', drawer ? 'opacity-100' : 'opacity-0')} onClick={() => setDrawer(false)} />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="منو"
          className={cn(
            'absolute inset-y-0 start-0 w-[min(86vw,var(--sidebar-w))] bg-surface shadow-pop transition-transform duration-200 ease-out',
            drawer ? 'translate-x-0' : 'translate-x-full',
          )}
        >
          {sidebar}
        </aside>
      </div>

      <div className="lg:ps-[var(--sidebar-w)] print:!ps-0">
        <header className="sticky top-0 z-20 flex print:hidden h-[var(--header-h)] items-center gap-3 border-b border-border bg-[color-mix(in_oklab,var(--color-bg)_85%,transparent)] px-4 backdrop-blur md:px-8">
          <button type="button" className="grid size-10 place-items-center rounded-control transition-colors duration-300 hover:bg-surface-2 lg:hidden" onClick={() => setDrawer(true)} aria-label="باز کردن منو" aria-expanded={drawer}>
            <Menu className="size-5" aria-hidden />
          </button>
          <div className="flex items-center lg:hidden">
            <Logo name={brand.name} logos={brand.logo} compact />
          </div>
          <div className="hidden text-sm text-muted md:block">{today}</div>
          <div className="ms-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <ThemeToggle initial={me.preferences.theme} signedIn />
            </div>
            <NotificationBell ws={nav.workspace} />
            <UserMenu me={me} current={nav.workspace} />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8 md:py-10 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
