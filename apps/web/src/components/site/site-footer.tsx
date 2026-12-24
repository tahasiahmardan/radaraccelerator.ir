import type { BrandTokens, ContactContent, SiteContent } from '@radar/contracts';
import { ChevronField } from '@radar/ui';
import Link from 'next/link';
import { toPersianDigits } from '@/lib/format';
import { PUBLIC_PAGES } from '@/lib/site';
import { Logo } from '../logo';
import { ThemeToggle } from '../theme-toggle';

/** Public site footer (approved in checkpoint 1.3): ink block with the chevron field. Text and contact facts come from the cms blocks "site" and "contact". */
export function SiteFooter({ brand, theme, signedIn, site, contact }: { brand: { name: string; tagline: string; logo?: BrandTokens['logo'] }; theme: 'light' | 'dark' | 'system'; signedIn: boolean; site: SiteContent; contact: ContactContent }) {
  const facts = [contact.address, contact.phone ? toPersianDigits(contact.phone) : null, contact.email].filter(Boolean) as string[];
  const half = Math.ceil((PUBLIC_PAGES.length - 1) / 2);
  return (
    <footer className="mt-24 border-t border-border bg-ink-block text-on-ink/75">
      <div className="relative mx-auto grid max-w-[1200px] grid-cols-1 gap-10 overflow-hidden px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr] md:px-8">
        <ChevronField className="pointer-events-none absolute -end-20 bottom-0 w-[420px] text-primary opacity-25" />
        <div className="relative">
          <Logo name={brand.name} tagline={brand.tagline} onInk logos={brand.logo} variant="logotype" />
          <p className="mt-4 max-w-[40ch] text-sm leading-7">{site.footerIntro}</p>
        </div>
        <nav aria-label="پیوندهای پانویس" className="relative grid grid-cols-2 gap-6 text-sm md:col-span-1">
          {[PUBLIC_PAGES.slice(1, half + 1), PUBLIC_PAGES.slice(half + 1)].map((group, i) => (
            <div key={i}>
              <div className="font-semibold text-on-ink">{i === 0 ? brand.name : 'راهنما'}</div>
              <ul className="mt-3 space-y-1">
                {group.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/${p.slug}`} className="inline-flex min-h-8 items-center transition-colors hover:text-on-ink">{p.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="relative text-sm">
          <div className="font-semibold text-on-ink">تماس</div>
          {facts.length ? (
            <ul className="mt-3 space-y-1.5 leading-7">{facts.map((f) => <li key={f} dir="auto">{f}</li>)}</ul>
          ) : (
            <p className="mt-3 leading-7">[جای‌گذار] نشانی، تلفن و ایمیل از بخش محتوا.</p>
          )}
          <Link href="/contact" className="mt-3 inline-flex min-h-8 items-center font-semibold text-on-ink hover:underline">صفحه‌ی تماس</Link>
        </div>
      </div>
      <div className="border-t border-on-ink/10">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-5 text-sm md:px-8">
          <span>{site.copyright}</span>
          <ThemeToggle initial={theme} signedIn={signedIn} onInk />
        </div>
      </div>
    </footer>
  );
}
