import Link from 'next/link';
import type { ReactNode } from 'react';

/** Page header for public inner pages (approved in 1.3): breadcrumb, title, one line of context. */
export function PageHero({ crumbs, title, children, meta }: { crumbs: { href?: string; label: string }[]; title: string; children?: ReactNode; meta?: ReactNode }) {
  return (
    <section className="px-3 pt-3 md:px-5 md:pt-5">
      <div className="relative mx-auto max-w-[1360px] overflow-hidden rounded-hero border border-on-ink/10 bg-ink-block text-on-ink [--color-ink-block:var(--page-hero-bg)] [--color-on-ink:var(--page-hero-text)]">
        <div className="relative mx-auto max-w-[1200px] px-5 py-12 md:px-8 md:py-20">
          <nav aria-label="مسیر صفحه" className="text-sm text-on-ink/(--page-hero-crumb)">
            <ol className="flex flex-wrap items-center gap-1.5">
              {crumbs.map((c, i) => (
                <li key={c.label} className="flex items-center gap-1.5">
                  {i > 0 ? <span aria-hidden>/</span> : null}
                  {c.href ? <Link href={c.href} className="hover:text-on-ink">{c.label}</Link> : <span aria-current="page" className="text-on-ink/85">{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
          {meta ? <div className="mt-6 flex flex-wrap items-center gap-3">{meta}</div> : null}
          <h1 className="mt-4 max-w-[24ch] text-balance text-[34px] font-black leading-[1.25] text-on-ink md:text-[52px]">{title}</h1>
          {children ? <div className="mt-4 max-w-[60ch] text-[17px] leading-9 text-on-ink/75">{children}</div> : null}
        </div>
      </div>
    </section>
  );
}
