'use client';

import type { NavItem } from '@radar/contracts';
import { cn } from '@radar/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NavIconView } from '../icons';
import { StateIcon } from './state-badge';

export function isActiveHref(pathname: string, href: string, all: NavItem[]): boolean {
  if (pathname === href) return true;
  if (!pathname.startsWith(`${href}/`)) return false;
  // Prefer the longest matching item (e.g. /coach vs /coach/companies).
  return !all.some((i) => i.href.length > href.length && (pathname === i.href || pathname.startsWith(`${i.href}/`)));
}

export function SidebarNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="منوی اصلی">
      <ul className="flex flex-col gap-1">
        {items.map((item) => {
          const current = isActiveHref(pathname, item.href, items);
          const dimmed = item.state === 'locked' || item.state === 'preview';
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'group relative flex h-11 items-center gap-3 rounded-control px-3 text-[14.5px] transition-colors duration-300',
                  current
                    ? 'bg-primary-soft font-semibold text-text-strong before:absolute before:inset-y-2 before:start-0 before:w-[3px] before:rounded-full before:bg-primary'
                    : 'text-text hover:bg-surface-2',
                  dimmed && !current && 'text-muted',
                )}
              >
                <NavIconView name={item.icon} className={cn('size-[19px] shrink-0 transition-colors duration-300', current ? 'text-link' : 'text-muted group-hover:text-text')} />
                <span className="flex-1 truncate">{item.label}</span>
                <StateIcon state={item.state} className="text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
