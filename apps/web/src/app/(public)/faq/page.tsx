import { StatePanel } from '@radar/ui';
import { CloudOff, MessageCircleQuestion } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FaqList } from '@/components/site/faq-list';
import { PageHero } from '@/components/site/page-hero';
import { jsonLd, pageMetadata } from '@/lib/page-metadata';
import { getFaq } from '@/lib/server-api';

const DESCRIPTION = 'پاسخ پرسش‌های رایج درباره‌ی برنامه‌ها، پذیرش و حساب کاربری در رادار.';
export const metadata: Metadata = pageMetadata({ title: 'سؤالات متداول', description: DESCRIPTION, path: '/faq' });

/** Public Website › FAQ (checkpoint 2.3). Every published question, grouped by category. */
export default async function FaqPage() {
  const faq = await getFaq();
  return (
    <>
      {faq?.length ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
          })}
        />
      ) : null}
      <PageHero crumbs={[{ href: '/', label: 'خانه' }, { label: 'سؤالات متداول' }]} title="سؤالات متداول">{DESCRIPTION}</PageHero>
      <div className="mx-auto max-w-[880px] px-5 pt-12 md:px-8 md:pt-16">
        {faq === null ? (
          <div className="rounded-hero border border-border bg-surface">
            <StatePanel tone="danger" icon={<CloudOff />} title="سؤالات الان در دسترس نیست" description="چند دقیقه‌ی دیگر دوباره سر بزنید." />
          </div>
        ) : faq.length === 0 ? (
          <div className="rounded-hero border border-dashed border-border-strong bg-surface">
            <StatePanel icon={<MessageCircleQuestion />} title="هنوز سؤالی منتشر نشده است" description="می‌توانید پرسشتان را برای ما بفرستید." action={<Link href="/contact" className="font-normal text-link underline underline-offset-4">تماس با ما</Link>} />
          </div>
        ) : (
          <FaqList items={faq} />
        )}
        <p className="mt-12 text-[15px] leading-8 text-muted">
          هنوز سؤالی دارید؟ از طریق فرم <Link href="/contact" className="font-normal text-link underline underline-offset-4">تماس با ما</Link> برایمان بنویسید.
        </p>
      </div>
    </>
  );
}
