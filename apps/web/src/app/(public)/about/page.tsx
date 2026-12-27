import type { Metadata } from 'next';
import { CtaBand } from '@/components/site/cta-band';
import { SectionHero } from '@/components/site/section-hero';
import { RichText } from '@/components/site/rich-text';
import { pageMetadata } from '@/lib/page-metadata';
import { getPageBlock } from '@/lib/server-api';

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getPageBlock('about');
  return pageMetadata({ title: seo.title, description: seo.description, path: '/about', absoluteTitle: true });
}

/** Public Website › About Us (checkpoint 2.3). Copy comes from the cms block "about". */
export default async function AboutPage() {
  const about = await getPageBlock('about');
  return (
    <>
      <SectionHero page="about" title="درباره‌ی رادار">{about.lead}</SectionHero>
      <div className="mx-auto max-w-[1200px] px-5 pt-14 md:px-8 md:pt-20">
        <ol className="divide-y divide-border border-y border-border">
          {about.sections.map((s, i) => (
            <li key={s.title} className="grid grid-cols-1 gap-4 py-10 md:grid-cols-[minmax(0,300px)_1fr] md:gap-12 md:py-14">
              <h2 className="flex items-start gap-3 text-[24px] font-black leading-snug md:text-[28px]">
                <span className="text-[15px] font-bold text-link tabular">{(i + 1).toLocaleString('fa-IR', { minimumIntegerDigits: 2 })}</span>
                {s.title}
              </h2>
              <RichText source={s.body} headingLevel={3} className="max-w-[68ch]" />
            </li>
          ))}
        </ol>
      </div>
      <CtaBand title="برنامه‌ها را ببینید" text="فراخوان‌های باز و برنامه‌های پیش رو را در صفحه‌ی برنامه‌ها ببینید." cta={{ label: 'برنامه‌ها', href: '/programs' }} />
    </>
  );
}
