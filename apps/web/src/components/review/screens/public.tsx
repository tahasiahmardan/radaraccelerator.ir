import Link from 'next/link';
import { ArrowLeft, CalendarDays, CheckCircle2, ChevronDown, Clock, GraduationCap, Handshake, MessageSquareText, Smartphone, Users } from 'lucide-react';
import { Badge, buttonVariants, cn, Card, ChevronMark, Field, Input } from '@radar/ui';
import { Logo } from '@/components/logo';
import { PublicShell, SampleNote, type Go } from './shells';

const JOURNEY = [
  { title: 'ثبت‌نام و تکمیل پروفایل', text: '[جای‌گذار] توضیح کوتاه مرحله از بخش محتوا.' },
  { title: 'درخواست و ارزیابی', text: '[جای‌گذار] توضیح کوتاه مرحله از بخش محتوا.' },
  { title: 'شتاب‌دهی با کوچ و منتور', text: '[جای‌گذار] توضیح کوتاه مرحله از بخش محتوا.' },
  { title: 'ورود به بازار هدف', text: '[جای‌گذار] توضیح کوتاه مرحله از بخش محتوا.' },
];

export function HomeScreen({ go }: { go: Go }) {
  return (
    <PublicShell go={go}>
      <section className="px-3 pt-3 md:px-5 md:pt-5">
        <div className="relative mx-auto max-w-[1360px] overflow-hidden rounded-hero bg-primary text-black">
          <div className="relative mx-auto grid max-w-[1200px] items-center gap-10 px-5 py-14 md:grid-cols-[1.25fr_1fr] md:px-8 md:py-24">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black px-3 py-1 text-[13px] font-semibold text-white"><ChevronMark className="size-3.5 text-accent" /> ثبت‌نام دوره‌ی نمونه باز است</span>
              <h1 className="mt-6 text-[38px] font-black leading-[1.2] text-black md:text-[62px]">صادرات را جدی شروع کنید</h1>
              <p className="mt-5 max-w-[48ch] text-[17px] leading-9 text-black/80">[جای‌گذار] یک جمله‌ی معرفی از بخش محتوا: آموزش، کوچینگ و منتورینگ برای شرکت‌هایی که می‌خواهند وارد بازار جهانی شوند.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={go('login')} className={cn(buttonVariants({ size: 'lg', variant: 'ink' }), 'bg-black text-white hover:bg-black/85')}>شروع درخواست <ArrowLeft aria-hidden /></Link>
                <Link href={go('program')} className={cn(buttonVariants({ size: 'lg', variant: 'ink-outline' }), 'border-black text-black hover:bg-black hover:text-white')}>آشنایی با برنامه‌ها</Link>
              </div>
            </div>
            <Card className="border-0 bg-white/90 p-6 text-black shadow-pop backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">مسیر شرکت شما در رادار</span>
                <SampleNote />
              </div>
              <ol className="mt-5 space-y-3">
                {JOURNEY.map((s, i) => (
                  <li key={s.title} className="flex items-center gap-3">
                    <span className={i < 2 ? 'flex size-9 items-center justify-center rounded-[10px] bg-black text-sm font-bold text-white' : 'flex size-9 items-center justify-center rounded-[10px] bg-black/5 text-sm font-bold text-black/50'}>{(i + 1).toLocaleString('fa-IR')}</span>
                    <span className={i < 2 ? 'font-semibold' : 'text-black/55'}>{s.title}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[26px] font-black md:text-[34px]"><ChevronMark className="size-6 text-accent" /> رادار چه می‌دهد</h2>
          <SampleNote />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: GraduationCap, t: 'آموزش صادرات', d: '[جای‌گذار] دوره‌ها و منابع آموزشی برنامه.' },
            { icon: Users, t: 'کوچینگ', d: '[جای‌گذار] همراهی کوچ در طول برنامه.' },
            { icon: Handshake, t: 'منتورینگ', d: '[جای‌گذار] جلسه با متخصصان صادرات.' },
            { icon: MessageSquareText, t: 'شبکه‌ی خدمات', d: '[جای‌گذار] معرفی ارائه‌دهندگان خدمات صادراتی.' },
          ].map(({ icon: Icon, t, d }) => (
            <Card key={t} className="p-6">
              <span className="flex size-11 items-center justify-center rounded-[12px] bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
              <h3 className="mt-5 text-lg font-bold">{t}</h3>
              <p className="mt-2 text-[15px] leading-7 text-muted">{d}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8">
        <h2 className="text-[26px] font-black md:text-[34px]">برنامه‌های پیش رو</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <Link href={go('program')} className="group relative overflow-hidden rounded-hero bg-ink-block p-7 text-white">
            <div className="relative">
              <Badge tone="primary" dot className="bg-primary text-black">در حال ثبت‌نام</Badge>
              <h3 className="mt-10 text-2xl font-black text-white">برنامه‌ی شتاب‌دهی نمونه ۱</h3>
              <div className="mt-2 flex flex-wrap gap-4 text-sm text-white/70"><span>شروع: بهمن ۱۴۰۵</span><span>مهلت درخواست: ۳۰ دی</span></div>
              <span className="mt-6 inline-flex items-center gap-2 font-semibold text-primary">جزئیات و درخواست <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" aria-hidden /></span>
            </div>
          </Link>
          <Card className="flex flex-col justify-between p-7">
            <div>
              <Badge dot>به‌زودی</Badge>
              <h3 className="mt-10 text-2xl font-black">برنامه‌ی شتاب‌دهی نمونه ۲</h3>
              <div className="mt-2 text-sm text-muted">شروع: فروردین ۱۴۰۶</div>
            </div>
            <span className="mt-6 text-sm text-muted">اطلاع‌رسانی بعد از باز شدن ثبت‌نام</span>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 pt-20 md:px-8">
        <div className="grid gap-10 rounded-hero border border-border bg-surface p-7 md:grid-cols-[1fr_1.4fr] md:p-10">
          <div>
            <h2 className="text-[26px] font-black md:text-[30px]">سؤالات متداول</h2>
            <p className="mt-3 text-muted">[جای‌گذار] پاسخ‌ها از بخش محتوا تکمیل می‌شود.</p>
          </div>
          <div className="divide-y divide-border">
            {['چه شرکت‌هایی می‌توانند درخواست بدهند؟', 'هزینه‌ی شرکت در برنامه چقدر است؟', 'ارزیابی درخواست چطور انجام می‌شود؟'].map((q, i) => (
              <details key={q} open={i === 0} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">{q}<ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden /></summary>
                <p className="mt-3 text-[15px] leading-8 text-muted">[جای‌گذار] پاسخ از بخش محتوا.</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

export function ProgramScreen({ go }: { go: Go }) {
  return (
    <PublicShell go={go}>
      <section className="relative overflow-hidden bg-ink-block text-white">
        <div className="relative mx-auto max-w-[1200px] px-5 py-14 md:px-8 md:py-20">
          <nav className="text-sm text-white/60" aria-label="مسیر"><Link href={go('home')}>خانه</Link> / <span>برنامه‌ها</span></nav>
          <div className="mt-6 flex flex-wrap items-center gap-3"><Badge dot className="bg-primary text-black">در حال ثبت‌نام</Badge><SampleNote className="border-white/30 text-white/60" /></div>
          <h1 className="mt-4 text-[34px] font-black text-white md:text-[52px]">برنامه‌ی شتاب‌دهی نمونه ۱</h1>
          <p className="mt-4 max-w-[60ch] text-[17px] leading-9 text-white/75">[جای‌گذار] خلاصه‌ی برنامه از بخش محتوا.</p>
        </div>
      </section>
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-12 md:px-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-12">
          <section>
            <h2 className="text-2xl font-bold">این برنامه برای چه شرکت‌هایی است</h2>
            <ul className="mt-5 space-y-3">
              {['[جای‌گذار] شرط اول از تنظیمات برنامه', '[جای‌گذار] شرط دوم از تنظیمات برنامه', '[جای‌گذار] شرط سوم از تنظیمات برنامه'].map((t) => (
                <li key={t} className="flex gap-3"><CheckCircle2 className="mt-1 size-5 shrink-0 text-link" aria-hidden />{t}</li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-2xl font-bold">مراحل پذیرش</h2>
            <p className="mt-2 text-sm text-muted">مراحل هر برنامه در پنل مدیریت تنظیم می‌شود؛ این‌ها نمونه‌اند.</p>
            <ol className="mt-6 grid gap-3 sm:grid-cols-2">
              {['ارسال درخواست', 'بررسی رزومه و مصاحبه‌ی اولیه', 'ارزیابی‌های تخصصی', 'مصاحبه‌ی شورای راهبردی'].map((s, i) => (
                <li key={s} className="flex items-center gap-4 rounded-card border border-border bg-surface p-4">
                  <span className="text-[28px] font-black text-primary tabular">{(i + 1).toLocaleString('fa-IR')}</span>
                  <span className="font-semibold">{s}</span>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2 className="text-2xl font-bold">دوره‌ها</h2>
            <div className="mt-5 divide-y divide-border rounded-card border border-border bg-surface">
              {['[جای‌گذار] دوره‌ی آمادگی صادراتی', '[جای‌گذار] دوره‌ی شناخت بازار هدف', '[جای‌گذار] دوره‌ی بازاریابی بین‌المللی'].map((c, i) => (
                <div key={c} className="flex items-center justify-between gap-4 p-4">
                  <div className="flex items-center gap-3"><GraduationCap className="size-5 text-muted" aria-hidden /><span>{c}</span></div>
                  <span className="text-sm text-muted tabular">{`${((i + 2) * 4).toLocaleString('fa-IR')} ساعت`}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="overflow-hidden">
            <div className="bg-primary p-5 text-black">
              <div className="text-sm text-black/70">مهلت ارسال درخواست</div>
              <div className="mt-1 text-2xl font-black">۳۰ دی ۱۴۰۵</div>
            </div>
            <dl className="divide-y divide-border px-5">
              {[
                [CalendarDays, 'شروع برنامه', 'بهمن ۱۴۰۵'],
                [Clock, 'مدت', '۶ ماه'],
                [Users, 'ظرفیت', '۲۰ شرکت'],
              ].map(([Icon, k, v]) => {
                const I = Icon as typeof Clock;
                return (
                  <div key={k as string} className="flex items-center justify-between py-3.5 text-[15px]">
                    <dt className="flex items-center gap-2 text-muted"><I className="size-4" aria-hidden />{k as string}</dt>
                    <dd className="font-semibold text-text-strong">{v as string}</dd>
                  </div>
                );
              })}
            </dl>
            <div className="p-5 pt-2">
              <Link href={go('login')} className={cn(buttonVariants({ size: 'lg' }), 'w-full')}>شروع درخواست <ArrowLeft aria-hidden /></Link>
              <p className="mt-3 text-center text-[13px] text-muted">ابتدا با شماره‌ی موبایل ثبت‌نام می‌کنید.</p>
            </div>
          </Card>
        </aside>
      </div>
    </PublicShell>
  );
}

export function LoginScreen({ go, step }: { go: Go; step: 'phone' | 'code' }) {
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-primary p-12 text-black lg:flex lg:flex-col">
        <span className="relative [&_.text-muted]:text-black/70 [&_.text-text-strong]:text-black [&_span.border-dashed]:border-black/40"><Logo name="رادار" tagline="شتابدهنده آنلاین اتاق بازرگانی اصفهان" /></span>
        <div className="relative mt-auto">
          <h2 className="text-[40px] font-black leading-tight text-black">یک حساب،<br />کل مسیر صادرات</h2>
          <p className="mt-4 max-w-[40ch] text-black/75">از ثبت‌نام تا پایان برنامه در همین فضای کاری می‌مانید؛ بعد از پذیرش حساب جدید لازم نیست.</p>
        </div>
      </div>
      <div className="flex flex-col px-5 py-8 md:px-10">
        <div className="flex items-center justify-between">
          <Link href={go('home')} className="lg:invisible"><Logo name="رادار" /></Link>
          <Link href={go('home')} className="text-sm text-link">بازگشت به سایت</Link>
        </div>
        <div className="m-auto w-full max-w-[400px] py-10">
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><Smartphone className="size-6" aria-hidden /></span>
          {step === 'phone' ? (
            <>
              <h1 className="mt-6 text-[26px] font-bold">ورود یا ثبت‌نام</h1>
              <p className="mt-2 text-muted">شماره‌ی موبایل را وارد کنید تا کد تأیید پیامک شود.</p>
              <div className="mt-8 space-y-5">
                <Field id="phone" label="شماره‌ی موبایل" hint="مثال: ۰۹۱۲۳۴۵۶۷۸۹">
                  <Input id="phone" dir="ltr" inputMode="numeric" autoComplete="tel" className="text-start text-lg tracking-wider" defaultValue="0912 345 6789" aria-describedby="phone-hint" />
                </Field>
                <Link href={go('login', 'step=code')} className={cn(buttonVariants({ size: 'lg' }), 'w-full')}>دریافت کد</Link>
              </div>
            </>
          ) : (
            <>
              <h1 className="mt-6 text-[26px] font-bold">کد تأیید</h1>
              <p className="mt-2 text-muted">کد ۵ رقمی به <span dir="ltr" className="font-semibold text-text-strong">0912 345 6789</span> پیامک شد. <Link href={go('login')} className="text-link">ویرایش شماره</Link></p>
              <div className="mt-8 flex justify-center gap-2" dir="ltr">
                {['1', '1', '', '', ''].map((d, i) => (
                  <input key={i} aria-label={`رقم ${(i + 1).toLocaleString('fa-IR')}`} defaultValue={d} inputMode="numeric" maxLength={1} className={'size-14 rounded-control border bg-surface text-center text-xl font-bold ' + (i === 2 ? 'border-focus ring-[3px] ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)]' : 'border-border-strong')} />
                ))}
              </div>
              <div className="mt-4 text-center text-sm text-muted">ارسال دوباره تا <span className="tabular font-semibold text-text-strong">۰:۴۸</span></div>
              <Link href={go('company-dashboard')} className={cn(buttonVariants({ size: 'lg' }), 'mt-8 w-full')}>ورود</Link>
            </>
          )}
          <p className="mt-8 text-center text-[13px] text-muted">با ورود، <span className="text-link">قوانین و حریم خصوصی</span> را می‌پذیرید.</p>
        </div>
      </div>
    </div>
  );
}
