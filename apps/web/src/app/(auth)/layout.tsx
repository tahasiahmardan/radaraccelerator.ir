import { ChevronField } from '@radar/ui';
import { cookies } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { getBranding } from '@/lib/server-api';

/**
 * Sign-in, sign-up and recovery (design approved in checkpoint 1.3): a primary brand panel with the
 * chevron field on large screens, and the form column with a way back to the site on every size.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const [brand, jar] = await Promise.all([getBranding(), cookies()]);
  const name = brand?.name ?? 'رادار';
  const tagline = brand?.tagline ?? '';
  const saved = jar.get('radar_theme')?.value;
  const theme = saved === 'light' || saved === 'dark' ? saved : 'system';
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-primary p-12 text-black lg:flex lg:flex-col" aria-label={`درباره‌ی ${name}`}>
        <ChevronField className="pointer-events-none absolute -start-10 bottom-0 w-[640px] text-black opacity-20" rows={8} cols={10} />
        <Link href="/" className="relative w-fit [&_.text-muted]:text-black/70 [&_.text-text-strong]:text-black [&_span.border-dashed]:border-black/40 [&_span.border-dashed]:text-black/60">
          <Logo name={name} tagline={tagline} logos={brand?.logo} variant="vertical" />
        </Link>
        <div className="relative mt-auto">
          <p className="text-[40px] font-black leading-tight text-black">
            یک حساب،
            <br />
            کل مسیر صادرات
          </p>
          <p className="mt-4 max-w-[40ch] leading-8 text-black/75">
            از ثبت‌نام تا پایان برنامه در همین فضای کاری می‌مانید؛ بعد از پذیرش، حساب جدید لازم نیست.
          </p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col px-5 py-5 md:px-10 md:py-8">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="rounded-control lg:invisible" aria-label={`${name}، صفحه‌ی اصلی`}>
            <Logo name={name} logos={brand?.logo} />
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/" className="hidden min-h-11 items-center rounded-control px-3 text-sm font-medium text-link hover:underline sm:inline-flex">
              بازگشت به سایت
            </Link>
            <ThemeToggle initial={theme} signedIn={false} />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[420px] pb-10 pt-8 md:my-auto md:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
