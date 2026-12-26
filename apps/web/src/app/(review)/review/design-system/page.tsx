import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/logo';
import { reviewEnabled } from '@/components/review/enabled';
import { Buttons, Charts, Colors, Data, Feedback, Forms, Phases, Section, States, StatusAndBadges, TabsDemo, Typography } from '@/components/review/ds/sections';

export const metadata: Metadata = { title: 'دیزاین سیستم رادار', robots: { index: false, follow: false } };

const NAV = [
  ['colors', 'رنگ'],
  ['type', 'تایپوگرافی'],
  ['buttons', 'دکمه'],
  ['forms', 'فرم'],
  ['status', 'وضعیت'],
  ['phases', 'مراحل'],
  ['data', 'داده و جدول'],
  ['charts', 'نمودار'],
  ['tabs', 'تب'],
  ['feedback', 'پیام'],
  ['states', 'حالت‌ها'],
] as const;

export default async function DesignSystemPage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  if (!reviewEnabled()) notFound();
  const { theme } = await searchParams;
  return (
    <div data-theme={theme === 'dark' ? 'dark' : 'light'} className="min-h-dvh bg-bg text-text">
      <header className="relative overflow-hidden bg-primary text-black">
        <div className="relative mx-auto max-w-[1200px] px-5 py-12 md:px-8 md:py-16">
          <span className="[&_.text-muted]:text-black/70 [&_.text-text-strong]:text-black [&_span.border-dashed]:border-black/40">
            <Logo name="رادار" tagline="شتابدهنده آنلاین اتاق بازرگانی اصفهان" />
          </span>
          <h1 className="mt-8 text-[34px] font-black leading-[1.25] text-black md:text-[52px]">دیزاین سیستم رادار</h1>
          <p className="mt-3 max-w-[60ch] text-[16px] leading-8 text-black/80">
            ترکیب انتخاب‌شده (D-12): پنل‌ها آرام و خلوت، سایت عمومی و کارت فاز با هندسه‌ی شِورونی. همه‌ی رنگ‌ها و فونت از توکن‌ها می‌آیند و از تنظیمات برند قابل تغییرند.
          </p>
        </div>
      </header>
      <nav className="sticky top-0 z-10 border-b border-border bg-bg/90 backdrop-blur" aria-label="بخش‌ها">
        <div className="mx-auto flex max-w-[1200px] gap-1 overflow-x-auto px-5 py-2 md:px-8">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-text">{label}</a>
          ))}
        </div>
      </nav>
      <main className="mx-auto max-w-[1200px] px-5 md:px-8">
        <Section id="colors" title="رنگ" note="هر رنگ یک نقش دارد. آبی و نارنجی هرگز با هم روی سطح بزرگ نمی‌آیند."><Colors /></Section>
        <Section id="type" title="تایپوگرافی" note="Vazirmatn، اعداد فارسی، اعداد مالی جدولی."><Typography /></Section>
        <Section id="buttons" title="دکمه" note="یک اقدام اصلی در هر بخش؛ ارتفاع ۴۶ پیکسل."><Buttons /></Section>
        <Section id="forms" title="فرم" note="برچسب بالای فیلد، خطا به صورت متن زیر فیلد، حلقه‌ی فوکوس آبی."><Forms /></Section>
        <Section id="status" title="وضعیت و دسترسی"><StatusAndBadges /></Section>
        <Section id="phases" title="فاز و مراحل" note="امضای بصری رادار: شِورون‌ها از هندسه‌ی لوگو."><Phases /></Section>
        <Section id="data" title="آمار و جدول"><Data /></Section>
        <Section id="charts" title="نمودار" note="خط و ستون نازک، یک محور، راهنما، جدول داده."><Charts /></Section>
        <Section id="tabs" title="تب" note="با کلیدهای جهت قابل پیمایش."><TabsDemo /></Section>
        <Section id="feedback" title="پیام و تأیید"><Feedback /></Section>
        <Section id="states" title="بارگذاری، خالی، خطا، قفل" note="هر صفحه این چهار حالت را دارد."><States /></Section>
      </main>
      <footer className="border-t border-border py-8 text-center text-[13px] text-muted">نقطه‌ی بازبینی ۱.۲ · فقط در محیط آزمایشی</footer>
    </div>
  );
}
