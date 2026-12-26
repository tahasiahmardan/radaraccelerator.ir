import { featuredImageUrl, type HomeContent } from '@radar/contracts';
import { cn } from '@radar/ui';
import { ChevronLeft, ClipboardCheck, ContactRound, Earth, MapPin, MessagesSquare } from 'lucide-react';

const milestones = [
  { title: 'ثبت‌نام شرکت', detail: 'تکمیل پروفایل شرکت', icon: ContactRound },
  { title: 'درخواست و ارزیابی', detail: 'بررسی آمادگی صادرات', icon: ClipboardCheck },
  { title: 'شتاب‌دهی', detail: 'همراهی کوچ و منتور', icon: MessagesSquare },
  { title: 'ورود به بازار هدف', detail: 'اجرای برنامهٔ صادرات', icon: Earth },
];

export function HomeJourney({ journey }: { journey: HomeContent['journey'] }) {
  const { desktopFileId, mobileFileId, alt } = journey;
  return (
    <section aria-labelledby="journey-title" className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8 md:pt-24">
      <h2 id="journey-title" className="text-[26px] font-black md:text-[34px]">{journey.title}</h2>
      {desktopFileId ? (
        <picture className="mt-8 block">
          {mobileFileId && <source media="(max-width: 767px)" srcSet={featuredImageUrl(mobileFileId)} />}
          <img src={featuredImageUrl(desktopFileId)} alt={alt ?? journey.title} loading="lazy"
            className="mx-auto h-auto w-full max-w-full rounded-hero" />
        </picture>
      ) : (
        <DefaultJourney />
      )}
    </section>
  );
}

/** Responsive default illustration, with selectable labels and a meaningful reading order. */
function DefaultJourney() {
  return (
    <ol className="mt-8 grid rounded-hero border border-border bg-surface px-5 py-7 md:grid-cols-4 md:px-3 md:py-12">
      {milestones.map(({ title, detail, icon: Icon }, index) => {
        const last = index === milestones.length - 1;
        return (
          <li key={title} className="relative flex min-w-0 items-center gap-4 py-5 first:pt-0 last:pb-0 md:flex-col md:px-2 md:py-0 md:text-center">
            {!last && (
              <span aria-hidden className="absolute start-8 top-[calc(100%-1.25rem)] grid h-10 place-items-center border-s-2 border-dotted border-primary md:start-1/2 md:top-12 md:h-0 md:w-full md:border-s-0 md:border-t-2">
                <ChevronLeft className="absolute size-4 -translate-x-px -rotate-90 bg-surface text-link md:translate-x-0 md:-translate-y-px md:rotate-0" />
              </span>
            )}
            <div aria-hidden className={cn(
              'relative grid size-16 shrink-0 place-items-center rounded-full border-[5px] border-surface ring-1 ring-inset md:size-24',
              last ? 'bg-accent-soft ring-accent' : 'bg-primary-soft ring-primary',
            )}>
              <Icon className="size-8 text-text-strong md:size-12" strokeWidth={1.4} />
              {last && <MapPin className="absolute end-0 top-0 size-6 fill-accent text-text-strong md:size-8" strokeWidth={1.6} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black leading-8 lg:text-xl">{title}</h3>
              <p className="mt-1 text-[15px] leading-7 text-muted">{detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
