'use client';

import { cn } from '@radar/ui';
import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PUBLIC_PAGES } from '@/lib/site';

/** Menu sheet for tablet and mobile. Closes on navigation, Escape, or a click outside. */
export function MobileSiteNav() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onClick = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={root} className="lg:hidden">
      <button
        type="button"
        className="site-icon grid size-10 place-items-center rounded-control border border-border transition-colors duration-300 hover:bg-surface-2"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={open ? 'بستن منو' : 'باز کردن منو'}
      >
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open ? (
        <nav id="site-menu" aria-label="منوی سایت" className="absolute end-4 top-[64px] w-[min(18rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-2 shadow-pop md:end-8">
          <ul className="grid gap-0.5">
            {PUBLIC_PAGES.map((p) => {
              const href = `/${p.slug}`;
              const current = p.slug ? path === href || path.startsWith(`${href}/`) : path === '/';
              return (
                <li key={p.slug}>
                  <Link href={href} aria-current={current ? 'page' : undefined} className={cn('flex h-11 items-center rounded-control px-3 text-[14.5px] transition-colors duration-300 hover:bg-surface-2', current && 'bg-primary-soft font-semibold text-text-strong')}>
                    {p.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
