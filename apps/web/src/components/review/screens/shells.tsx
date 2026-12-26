import Link from 'next/link';
import type { ReactNode } from 'react';
import { Bell, Menu, Search } from 'lucide-react';
import { Avatar, Badge, Button, cn } from '@radar/ui';
import { Logo } from '@/components/logo';
import { NavIconView } from '@/components/icons';
import { PUBLIC_NAV, WORKSPACE_NAV, type ScreenKey } from './nav';

export type Go = (screen: ScreenKey, extra?: string) => string;

export function SampleNote({ className }: { className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full border border-dashed border-border-strong px-2.5 py-0.5 text-[11px] text-muted', className)}>داده‌ی نمونه</span>;
}

export function PublicShell({ go, children }: { go: Go; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-20 border-b border-border bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-8 px-5 md:px-8">
          <Link href={go('home')} className="shrink-0 max-sm:[&_.text-\[11px\]]:hidden"><Logo name="رادار" tagline="شتابدهنده آنلاین اتاق بازرگانی اصفهان" /></Link>
          <nav className="hidden flex-1 gap-6 text-[14.5px] text-text lg:flex" aria-label="ناوبری اصلی">
            {PUBLIC_NAV.map((n) => (n === 'برنامه‌ها' ? <Link key={n} href={go('program')} className="hover:text-link">{n}</Link> : <span key={n}>{n}</span>))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <Link href={go('login')} className="hidden h-10 items-center rounded-control px-3 text-[14.5px] hover:bg-surface-2 sm:inline-flex">ورود</Link>
            <Link href={go('login')} className="inline-flex h-10 items-center whitespace-nowrap rounded-control bg-text-strong px-3 text-[14.5px] font-semibold text-bg sm:px-4">ثبت‌نام شرکت</Link>
            <details className="relative lg:hidden">
              <summary className="inline-flex size-10 cursor-pointer list-none items-center justify-center rounded-control border border-border" aria-label="منو"><Menu className="size-5" aria-hidden /></summary>
              <nav className="absolute end-0 top-12 w-56 rounded-card border border-border bg-surface p-2 shadow-pop" aria-label="ناوبری اصلی">
                {PUBLIC_NAV.map((n) => (
                  <Link key={n} href={n === 'برنامه‌ها' ? go('program') : go('home')} className="flex h-11 items-center rounded-control px-3 text-[14.5px] hover:bg-surface-2">{n}</Link>
                ))}
              </nav>
            </details>
          </div>
        </div>
      </header>
      {children}
      <footer className="mt-20 bg-ink-block text-white/75">
        <div className="relative mx-auto grid max-w-[1200px] gap-10 overflow-hidden px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-8">
          <div className="relative">
            <span className="[&_.text-muted]:text-white/60 [&_.text-text-strong]:text-white [&_span.border-dashed]:border-white/30"><Logo name="رادار" tagline="شتابدهنده آنلاین اتاق بازرگانی اصفهان" /></span>
            <p className="mt-4 max-w-[40ch] text-sm leading-7">[جای‌گذار] معرفی کوتاه رادار از بخش محتوا.</p>
          </div>
          <div className="relative text-sm">
            <div className="font-semibold text-white">رادار</div>
            <ul className="mt-3 space-y-2">{PUBLIC_NAV.slice(0, 4).map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
          <div className="relative text-sm">
            <div className="font-semibold text-white">تماس</div>
            <p className="mt-3 leading-7">[جای‌گذار] نشانی، تلفن و ایمیل از بخش محتوا.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function WorkspaceShell({ go, workspace, current, title, subtitle, actions, children }: { go: Go; workspace: keyof typeof WORKSPACE_NAV; current: ScreenKey; title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  const ws = WORKSPACE_NAV[workspace];
  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-e border-border bg-surface px-4 py-5 lg:flex">
        <Link href={go('home')}><Logo name="رادار" tagline={ws.title} /></Link>
        <div className="relative mt-6">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input aria-label="جست‌وجو" placeholder="جست‌وجو" className="h-10 w-full rounded-control border border-border bg-surface-2 ps-9 text-sm placeholder:text-muted" />
        </div>
        <div className="mt-6 px-2 text-[11px] font-medium text-muted">منو</div>
        <nav className="mt-2 space-y-0.5" aria-label={ws.title}>
          {ws.items.map((it) => {
            const active = it.screen === current;
            const cls = cn(
              'flex h-11 items-center gap-3 rounded-control px-3 text-[14.5px] transition-colors duration-150',
              active ? 'bg-primary-soft font-semibold text-text-strong' : 'text-text hover:bg-surface-2',
              !it.screen && 'cursor-default',
            );
            const inner = (
              <>
                <NavIconView name={it.icon} className={cn('size-[19px]', active ? 'text-link' : 'text-muted')} />
                <span className="truncate">{it.label}</span>
              </>
            );
            return it.screen ? <Link key={it.label} href={go(it.screen)} aria-current={active ? 'page' : undefined} className={cls}>{inner}</Link> : <span key={it.label} className={cls}>{inner}</span>;
          })}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-card border border-border p-3">
          <Avatar name={ws.user} size={36} />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-text-strong">{ws.user}</div>
            <div className="truncate text-xs text-muted">{ws.role}</div>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b border-border bg-bg/90 px-4 backdrop-blur md:px-8">
          <span className="lg:hidden"><Logo compact /></span>
          <span className="truncate text-sm font-semibold text-text-strong lg:hidden">{ws.title}</span>
          <div className="ms-auto flex items-center gap-2">
            <SampleNote className="hidden sm:inline-flex" />
            <Button size="icon" variant="ghost" aria-label="اعلان‌ها" className="relative"><Bell aria-hidden /><span className="absolute end-2.5 top-2.5 size-2 rounded-full bg-accent" aria-hidden /></Button>
            <Avatar name={ws.user} size={34} className="lg:hidden" />
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-border bg-surface px-4 py-2 lg:hidden" aria-label={ws.title}>
          {ws.items.map((it) => {
            const active = it.screen === current;
            const cls = cn('inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-[13.5px]', active ? 'bg-primary-soft font-semibold text-text-strong' : 'text-muted');
            const inner = (<><NavIconView name={it.icon} className="size-4" />{it.label}</>);
            return it.screen ? <Link key={it.label} href={go(it.screen)} aria-current={active ? 'page' : undefined} className={cls}>{inner}</Link> : <span key={it.label} className={cls}>{inner}</span>;
          })}
        </nav>
        <main className="mx-auto max-w-[1160px] px-4 py-6 md:px-8 md:py-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              {subtitle ? <div className="text-sm text-muted">{subtitle}</div> : null}
              <h1 className="mt-1 text-[24px] font-bold md:text-[28px]">{title}</h1>
            </div>
            {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

export { Badge };
