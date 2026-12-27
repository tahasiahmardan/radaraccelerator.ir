import { buttonVariants, cn } from '@radar/ui';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { ctaLabel } from './cta-label';

type CtaBandProps = {
  title: string;
  text: string;
  cta: { label: string; href: string };
  id?: string;
  variant?: 'default' | 'home';
};

/** Closing call to action used at the end of public pages. */
export function CtaBand({ title, text, cta, id = 'cta-title', variant = 'default' }: CtaBandProps) {
  const home = variant === 'home';

  return (
    <section aria-labelledby={id} className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
      <div className={cn('relative overflow-hidden rounded-hero bg-primary-soft px-6 md:px-12', home ? 'py-8 md:py-10' : 'py-12 md:py-14')}>
        <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div className={home ? 'grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 md:gap-x-6 lg:gap-x-10' : 'max-w-[52ch]'}>
            {home && <LaunchIcon />}
            <h2 id={id} className={cn('text-[26px] font-black md:text-[32px]', home && 'md:self-end')}>{title}</h2>
            <p className={cn('mt-3 leading-8 text-muted', home && 'col-span-2 max-w-[52ch] md:col-span-1 md:self-start')}>{text}</p>
          </div>
          <Link
            href={cta.href}
            className={cn(
              buttonVariants({ size: 'lg' }),
              'shrink-0',
              home && 'bg-accent text-on-accent hover:bg-[color-mix(in_oklab,var(--color-accent)_88%,black)]',
              cta.href === '/contact' && 'font-normal',
            )}
          >
            {ctaLabel(cta)} <ArrowLeft aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

function LaunchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-14 text-primary sm:size-20 md:row-span-2 md:size-28 lg:size-36"
      fill="none"
      stroke="color-mix(in oklab, currentColor 86%, black)"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform="translate(24 0) scale(-1 1)">
        <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z" fill="currentColor" fillOpacity=".3" />
        <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.87 12.87 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z" fill="currentColor" fillOpacity=".1" />
        <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
        <circle cx="16" cy="8" r="2" fill="var(--color-primary-soft)" />
      </g>
    </svg>
  );
}
