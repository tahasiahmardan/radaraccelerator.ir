import type { ContactContent } from '@radar/contracts';
import { Card } from '@radar/ui';
import { Clock, ExternalLink, Mail, MapPin, Phone, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/site/contact-form';
import { SectionHero } from '@/components/site/section-hero';
import { toPersianDigits } from '@/lib/format';
import { pageMetadata } from '@/lib/page-metadata';
import { getPageBlock } from '@/lib/server-api';

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPageBlock('contact');
  return pageMetadata({ title: seo.title, description: seo.description, path: '/contact', absoluteTitle: true });
}

const PLACEHOLDER = '[جای‌گذار] از تنظیمات سایت وارد می‌شود.';

/**
 * Public Website › Contact Us (checkpoint 2.3). Every fact comes from the cms block "contact";
 * until Admin enters it the card says so, it is never invented.
 */
export default async function ContactPage() {
  const c = await getPageBlock('contact');
  const rows: { Icon: LucideIcon; label: string; value: string | null; href?: string; ltr?: boolean }[] = [
    { Icon: Phone, label: 'تلفن', value: c.phone, href: c.phone ? `tel:${c.phone.replace(/[^\d+]/g, '')}` : undefined, ltr: true },
    { Icon: Mail, label: 'ایمیل', value: c.email, href: c.email ? `mailto:${c.email}` : undefined, ltr: true },
    { Icon: MapPin, label: 'نشانی', value: c.address },
    { Icon: Clock, label: 'ساعت پاسخ‌گویی', value: c.hours },
  ];
  return (
    <>
      <SectionHero page="contact" title="تماس با رادار">{c.lead}</SectionHero>
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-4 px-5 pt-14 sm:grid-cols-2 md:px-8 md:pt-20">
        {rows.map(({ Icon, label, value, href, ltr }) => (
          <Card key={label} className="flex items-start gap-4 p-6">
            <span className="site-icon flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
            <div className="min-w-0">
              <h2 className="text-sm font-medium text-muted">{label}</h2>
              {value ? (
                href ? (
                  <a href={href} dir={ltr ? 'ltr' : undefined} className="mt-1 inline-block break-all text-lg font-semibold text-link hover:underline">{toPersianDigits(value)}</a>
                ) : (
                  <p className="mt-1 whitespace-pre-line text-lg font-semibold leading-8 text-text-strong">{value}</p>
                )
              ) : (
                <p className="mt-1 text-muted">{PLACEHOLDER}</p>
              )}
            </div>
          </Card>
        ))}
        {c.mapUrl ? <MapLink url={c.mapUrl} /> : null}
      </div>
      <section aria-labelledby="contact-form-title" className="mx-auto grid max-w-[1200px] gap-8 px-5 pt-14 md:px-8 md:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <h2 id="contact-form-title" className="text-2xl font-bold text-text-strong">پیام بفرستید</h2>
          <p className="mt-3 text-[15px] leading-8 text-muted">برای پرسش درباره‌ی برنامه‌ها، همکاری یا گزارش مشکل سایت، پیام بگذارید. پیام مستقیم به تیم رادار می‌رسد.</p>
        </div>
        <ContactForm />
      </section>
      <div className="mx-auto max-w-[1200px] px-5 pt-10 md:px-8">
        <p className="text-[15px] leading-8 text-muted">
          اگر شرکت شما در رادار حساب دارد، برای پیگیری کارها از بخش «پشتیبانی» در فضای کاری تیکت ثبت کنید. پاسخ‌های رایج را در <Link href="/faq" className="font-semibold text-link hover:underline">سؤالات متداول</Link> ببینید.
        </p>
      </div>
    </>
  );
}

function MapLink({ url }: { url: ContactContent['mapUrl'] & string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between gap-4 rounded-card border border-border bg-surface p-6 font-semibold text-link transition-colors hover:border-border-strong sm:col-span-2">
      دیدن نشانی روی نقشه
      <ExternalLink className="site-glyph size-4" aria-hidden />
    </a>
  );
}
