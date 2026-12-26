'use client';

import { cn } from '@radar/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PUBLIC_PAGES } from '@/lib/site';

/** Desktop navigation; the current page is marked for screen readers and visually. */
export function SiteNavLinks() {
  const path = usePathname();
  return (
    <ul className="flex items-center gap-1">
      {PUBLIC_PAGES.slice(1).map((p) => {
        const href = `/${p.slug}`;
        const current = path === href || path.startsWith(`${href}/`);
        return (
          <li key={p.slug}>
            <Link
              href={href}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-10 items-center whitespace-nowrap rounded-control px-2.5 text-[14.5px] transition-colors duration-300 hover:bg-surface-2 xl:px-3',
                current ? 'font-semibold text-text-strong after:absolute after:inset-x-3 after:-bottom-[15px] after:h-0.5 after:rounded-full after:bg-primary' : 'text-text',
              )}
            >
              {p.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
