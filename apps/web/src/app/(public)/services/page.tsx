import { Card, cn } from '@radar/ui';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CtaBand } from '@/components/site/cta-band';
import { OfferingIconView } from '@/components/site/home/offering-icon';
import { PageHero } from '@/components/site/page-hero';
import { pageMetadata } from '@/lib/page-metadata';
import { getPageBlock } from '@/lib/server-api';

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPageBlock('services');
  return pageMetadata({ title: seo.title, description: seo.description, path: '/services', absoluteTitle: true });
}

/** Public Website › Services (checkpoint 2.3). Items come from the cms block "services"; a card links only when Admin set a link. */
export default async function ServicesPage() {
  const services = await getPageBlock('services');
  return (
    <>
      <PageHero crumbs={[{ href: '/', label: 'خانه' }, { label: 'خدمات' }]} title="خدمات رادار">{services.lead}</PageHero>
      <div className="mx-auto max-w-[1200px] px-5 pt-14 md:px-8 md:pt-20">
        <ul className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2', services.items.length % 3 !== 0 && services.items.length % 4 === 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
          {services.items.map((s) => {
            const body = (
              <>
                <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><OfferingIconView name={s.icon} className="size-6" /></span>
                <h2 className="mt-6 text-xl font-bold">{s.title}</h2>
                <p className="mt-2 flex-1 text-[15px] leading-7 text-muted">{s.text}</p>
                {s.href ? (
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-link">
                    بیشتر بدانید <ArrowLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />
                  </span>
                ) : null}
              </>
            );
            return (
              <li key={s.title}>
                {s.href ? (
                  <Link href={s.href} className="group flex h-full flex-col rounded-card border border-border bg-surface p-6 shadow-card transition-colors duration-150 hover:border-border-strong md:p-7">{body}</Link>
                ) : (
                  <Card className="flex h-full flex-col p-6 md:p-7">{body}</Card>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <CtaBand title="از کجا شروع کنیم؟" text="با ساختن حساب شرکت، برای برنامه‌های باز درخواست بدهید." cta={{ label: 'ثبت نام', href: '/register' }} />
    </>
  );
}
