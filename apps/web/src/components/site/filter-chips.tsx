import { cn } from '@radar/ui';
import Link from 'next/link';

/** One row of filter links (server-rendered, shareable URLs). The active one is marked with aria-current. */
export function FilterChips({ label, items }: { label: string; items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="relative -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
      <ul className="flex w-max gap-2">
        {items.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              scroll={false}
              aria-current={it.active ? 'page' : undefined}
              className={cn(
                'inline-flex h-10 items-center whitespace-nowrap rounded-full border px-4 text-[14.5px] transition-colors duration-300',
                it.active ? 'border-text-strong bg-text-strong font-semibold text-bg' : 'border-border bg-surface hover:border-border-strong',
              )}
            >
              {it.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
