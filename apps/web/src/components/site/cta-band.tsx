import { buttonVariants, ChevronField, cn } from '@radar/ui';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { ctaLabel } from './cta-label';

/** Closing call to action used at the end of public pages. */
export function CtaBand({ title, text, cta, id = 'cta-title' }: { title: string; text: string; cta: { label: string; href: string }; id?: string }) {
  return (
    <section aria-labelledby={id} className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
      <div className="relative overflow-hidden rounded-hero bg-primary-soft px-6 py-12 md:px-12 md:py-14">
        <ChevronField className="pointer-events-none absolute -end-12 -top-8 w-[380px] text-primary opacity-40" />
        <div className="relative flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-[52ch]">
            <h2 id={id} className="text-[26px] font-black md:text-[32px]">{title}</h2>
            <p className="mt-3 leading-8 text-muted">{text}</p>
          </div>
          <Link href={cta.href} className={cn(buttonVariants({ size: 'lg' }), 'shrink-0', cta.href === '/contact' && 'font-normal')}>
            {ctaLabel(cta)} <ArrowLeft aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
