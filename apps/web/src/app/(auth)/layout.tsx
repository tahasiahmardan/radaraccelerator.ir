import { cookies } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import ship from '@/assets/auth-container-ship.webp';
import { Logo } from '@/components/logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { getBranding } from '@/lib/server-api';

/**
 * Sign-in, sign-up and recovery: a photographic brand panel on large
 * screens, and the form column with a way back to the site on every size.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const [brand, jar] = await Promise.all([getBranding(), cookies()]);
  const name = brand?.name ?? 'رادار';
  const tagline = brand?.tagline ?? '';
  const saved = jar.get('radar_theme')?.value;
  const theme = saved === 'light' || saved === 'dark' ? saved : 'system';
  return (
    <div data-site-icons className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside
        className="relative hidden overflow-hidden bg-ink-block bg-cover bg-center p-12 text-on-ink lg:flex lg:flex-col"
        style={{
          backgroundImage: [
            'linear-gradient(to bottom, rgb(5 16 26 / 65%) 148px, transparent 260px)',
            'linear-gradient(to top, rgb(5 16 26 / 94%), rgb(5 16 26 / 74%) 280px, transparent max(42%, 360px))',
            `url(${ship.src})`,
          ].join(', '),
        }}
        aria-label={`درباره‌ی ${name}`}
      >
        <Link href="/" className="relative w-fit">
          <Logo name={name} tagline={tagline} logos={brand?.logo} variant="vertical" onInk forceDark />
        </Link>
        <div className="relative mt-auto">
          <p className="text-[40px] font-black leading-tight">
            یک حساب،
            <br />
            کل مسیر صادرات
          </p>
          <p className="mt-4 max-w-[40ch] leading-8">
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
