import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@radar/ui';
import { reviewEnabled } from '@/components/review/enabled';
import type { ScreenKey } from '@/components/review/screens/nav';
import { SCREENS } from '@/components/review/screens/registry';

export const metadata: Metadata = { title: '۱۲ صفحه‌ی کلیدی رادار', robots: { index: false, follow: false } };

export default async function ScreensIndex({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  if (!reviewEnabled()) notFound();
  const { theme } = await searchParams;
  const dark = theme === 'dark';
  const groups = Object.entries(SCREENS).reduce<Record<string, [ScreenKey, string][]>>((acc, [k, v]) => {
    (acc[v.group] ??= []).push([k as ScreenKey, v.title]);
    return acc;
  }, {});
  let n = 0;
  return (
    <div data-theme={dark ? 'dark' : 'light'} className="min-h-dvh bg-bg text-text">
      <header className="relative overflow-hidden bg-primary text-black">
        <div className="relative mx-auto max-w-[1100px] px-5 py-12 md:px-8">
          <h1 className="text-[32px] font-black text-black md:text-[44px]">۱۲ صفحه‌ی کلیدی رادار</h1>
          <p className="mt-3 max-w-[60ch] text-black/80">نقطه‌ی بازبینی ۱.۳: طرح نهایی و قابل کلیک با دیزاین سیستم ۱.۲. داده‌ها نمونه‌اند. منوها و دکمه‌های اصلی بین صفحه‌ها جابه‌جا می‌کنند.</p>
          <Link href={dark ? '/review/screens' : '/review/screens?theme=dark'} className="mt-6 inline-flex h-10 items-center rounded-control bg-black px-4 text-sm font-semibold text-white">{dark ? 'نمایش روشن' : 'نمایش تیره'}</Link>
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] space-y-10 px-5 py-12 md:px-8">
        {Object.entries(groups).map(([g, items]) => (
          <section key={g}>
            <h2 className="text-xl font-bold">{g}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map(([k, t]) => {
                n += 1;
                return (
                  <Link key={k} href={`/review/screens/${k}${dark ? '?theme=dark' : ''}`}>
                    <Card className="flex items-center gap-4 p-5 transition-colors hover:border-primary">
                      <span className="text-2xl font-black tabular text-primary">{n.toLocaleString('fa-IR')}</span>
                      <span className="flex-1 font-semibold text-text-strong">{t}</span>
                      <ArrowLeft className="size-4 text-muted" aria-hidden />
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
