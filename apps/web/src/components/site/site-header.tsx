import type { BrandTokens } from '@radar/contracts';
import Link from 'next/link';
import { Logo } from '../logo';
import { MobileSiteNav } from './mobile-site-nav';
import { SiteNavLinks } from './site-nav-links';

/** Public site header (approved in checkpoint 1.3): calm bar, black "register" action, menu sheet on small screens. */
export function SiteHeader({ brand, signedInHref }: { brand: { name: string; tagline: string; logo?: BrandTokens['logo'] }; signedInHref: string | null }) {
  const strong = 'inline-flex h-10 items-center whitespace-nowrap rounded-control bg-text-strong px-2 text-sm sm:text-[14.5px] font-semibold text-bg transition-opacity duration-300 hover:opacity-85 sm:px-4';
  return (
    <header data-site-icons className="sticky top-0 z-30 border-b border-border bg-[color-mix(in_oklab,var(--color-bg)_90%,transparent)] backdrop-blur">
      <div className="relative mx-auto flex h-[72px] max-w-[1200px] items-center gap-2 px-3 sm:gap-6 sm:px-4 md:px-8">
        <Link href="/" aria-label={`${brand.name}، صفحه‌ی اصلی`} className="flex min-w-0 items-center max-sm:[&_.text-\[11px\]]:hidden">
          <Logo name={brand.name} tagline={brand.tagline} logos={brand.logo} className="min-w-0 shrink" />
        </Link>
        <nav aria-label="منوی سایت" className="hidden flex-1 lg:block">
          <SiteNavLinks />
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-2 lg:ms-0">
          {signedInHref ? (
            <Link href={signedInHref} className={strong}>پنل کاربری</Link>
          ) : (
            <>
              <Link href="/login" className="inline-flex h-10 items-center whitespace-nowrap rounded-control px-2 text-sm transition-colors duration-300 hover:bg-surface-2 sm:px-3 sm:text-[14.5px]">ورود</Link>
              <Link href="/register" className={strong}>ثبت نام</Link>
            </>
          )}
          <MobileSiteNav />
        </div>
      </div>
    </header>
  );
}
