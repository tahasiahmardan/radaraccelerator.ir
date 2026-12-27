import type { ReactNode } from 'react';
import { ArrowLeft, Bell, CalendarDays, CircleAlert, CircleCheck, FileText, Inbox, Info, Lock, RefreshCw, Search, TriangleAlert } from 'lucide-react';
import {
  Alert, Avatar, Badge, BarChart, Button, Card, Checkbox, ChevronMark, ChevronSteps, Field, Input, LineChart, PhaseBar,
  ProgressBar, Radio, Select, Skeleton, StatePanel, StatTile, Switch, Table, TBody, TD, TH, THead, TR, Tabs, Textarea,
} from '@radar/ui';
import { DialogDemo } from './dialog-demo';

const PHASES = ['آمادگی صادراتی', 'شناخت بازار هدف', 'ورود به بازار', 'توسعه و پایداری'];
const MONTHS = ['مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

export function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border py-12 first:border-t-0 md:py-16">
      <div className="mb-8 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <ChevronMark className="size-5 translate-y-1 text-primary" />
        <h2 className="text-[22px] font-bold md:text-[26px]">{title}</h2>
        {note ? <p className="basis-full text-[14.5px] text-muted md:basis-auto">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Swatch({ name, token, role }: { name: string; token: string; role: string }) {
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <div className="h-20" style={{ background: `var(${token})` }} />
      <div className="p-3">
        <div className="font-semibold text-text-strong">{name}</div>
        <div className="mt-0.5 font-mono text-xs text-muted" dir="ltr">{token}</div>
        <div className="mt-1 text-[13px] text-muted">{role}</div>
      </div>
    </div>
  );
}

export function Colors() {
  const brand = [
    { name: 'آبی برند', token: '--color-primary', role: 'دکمه‌ی اصلی، وضعیت فعال، پیشرفت' },
    { name: 'لینک', token: '--color-link', role: 'متن آبی و لینک (کنتراست ۴٫۵ به ۱)' },
    { name: 'نارنجی', token: '--color-accent', role: 'تأکید کم: نشانه، مقایسه در نمودار' },
    { name: 'جوهری', token: '--color-ink-block', role: 'کارت فاز و بخش‌های هندسی تیره' },
    { name: 'متن', token: '--color-text-strong', role: 'عنوان‌ها، دکمه‌ی مشکی hero' },
    { name: 'زمینه', token: '--color-bg', role: 'پس‌زمینه‌ی کاغذی صفحه' },
  ];
  const ui = [
    { name: 'سطح', token: '--color-surface', role: 'کارت و پنل' },
    { name: 'سطح دوم', token: '--color-surface-2', role: 'هاور، سرستون جدول' },
    { name: 'خط', token: '--color-border', role: 'مرز کارت و جداکننده' },
    { name: 'موفق', token: '--color-success', role: 'تأیید، انجام شد' },
    { name: 'هشدار', token: '--color-warning', role: 'نیاز به اصلاح، مهلت نزدیک' },
    { name: 'خطا', token: '--color-danger', role: 'رد، خطا، حذف' },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">{brand.map((c) => <Swatch key={c.token} {...c} />)}</div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">{ui.map((c) => <Swatch key={c.token} {...c} />)}</div>
    </div>
  );
}

export function Typography() {
  const rows = [
    { label: 'نمایشی ۵۶', cls: 'text-[34px] md:text-[56px] font-black leading-[1.25]', text: 'صادرات را جدی شروع کنید' },
    { label: 'عنوان صفحه ۳۲', cls: 'text-[26px] md:text-[32px] font-bold', text: 'داشبورد شرکت' },
    { label: 'عنوان بخش ۲۲', cls: 'text-[22px] font-bold', text: 'وظایف پیش رو' },
    { label: 'عنوان کارت ۱۷', cls: 'text-[17px] font-semibold', text: 'جلسه‌ی کوچینگ' },
    { label: 'متن ۱۶', cls: 'text-base leading-8', text: 'رادار به شرکت‌های تولیدی کمک می‌کند با آموزش، کوچینگ و منتورینگ صادرات را شروع کنند.' },
    { label: 'کوچک ۱۴', cls: 'text-sm text-muted', text: 'مهلت: سه‌شنبه ۲ دی' },
    { label: 'عدد جدولی', cls: 'text-[28px] font-bold tabular', text: '۱۲٬۴۵۰٬۰۰۰ تومان' },
  ];
  return (
    <Card className="divide-y divide-border">
      {rows.map((r) => (
        <div key={r.label} className="grid gap-2 p-5 md:grid-cols-[160px_1fr] md:items-baseline">
          <div className="text-[13px] text-muted">{r.label}</div>
          <div className={r.cls}>{r.text}</div>
        </div>
      ))}
    </Card>
  );
}

export function Buttons() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-5 p-6">
        <h3 className="font-semibold">پنل‌ها (آرام)</h3>
        <div className="flex flex-wrap gap-3">
          <Button>ذخیره‌ی تغییرات</Button>
          <Button variant="secondary">پیش‌نمایش</Button>
          <Button variant="ghost">انصراف</Button>
          <Button variant="destructive">حذف فایل</Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button loading>در حال ارسال</Button>
          <Button disabled>غیرفعال</Button>
          <Button size="sm" variant="secondary"><RefreshCw aria-hidden /> کوچک</Button>
          <Button size="icon" variant="ghost" aria-label="اعلان‌ها"><Bell aria-hidden /></Button>
          <Button variant="link">مشاهده‌ی همه</Button>
        </div>
      </Card>
      <div className="relative overflow-hidden rounded-hero bg-primary p-6 text-black">
        <div className="relative space-y-5">
          <h3 className="font-semibold text-black">سایت عمومی و hero (هندسی)</h3>
          <div className="flex flex-wrap gap-3">
            <Button variant="ink" size="lg" className="bg-black text-white hover:bg-black/85">شروع درخواست <ArrowLeft aria-hidden /></Button>
            <Button variant="ink-outline" size="lg" className="border-black text-black hover:bg-black hover:text-white">برنامه‌ها</Button>
          </div>
          <p className="text-sm text-black/75">روی بلوک آبی دکمه‌ها مشکی‌اند؛ متن سفید روی آبی کنتراست کافی ندارد.</p>
        </div>
      </div>
    </div>
  );
}

export function Forms() {
  return (
    <Card className="grid gap-6 p-6 md:grid-cols-2">
      <Field id="f-name" label="نام شرکت" required hint="همان نامی که در روزنامه‌ی رسمی ثبت شده است.">
        <Input id="f-name" defaultValue="شرکت نمونه" aria-describedby="f-name-hint" />
      </Field>
      <Field id="f-phone" label="شماره‌ی موبایل" required error="شماره باید ۱۱ رقم باشد و با ۰۹ شروع شود.">
        <Input id="f-phone" dir="ltr" inputMode="numeric" defaultValue="0912" aria-invalid aria-describedby="f-phone-error" className="text-start" />
      </Field>
      <Field id="f-market" label="بازار هدف">
        <Select id="f-market" defaultValue="">
          <option value="" disabled>انتخاب کنید</option>
          <option>کشورهای همسایه</option>
          <option>اتحادیه‌ی اوراسیا</option>
        </Select>
      </Field>
      <Field id="f-search" label="جست‌وجو" optional>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
          <Input id="f-search" placeholder="نام دوره یا وظیفه" className="ps-10" />
        </div>
      </Field>
      <Field id="f-desc" label="توضیح محصول" className="md:col-span-2" hint="حداکثر ۵۰۰ کاراکتر.">
        <Textarea id="f-desc" aria-describedby="f-desc-hint" />
      </Field>
      <fieldset className="flex flex-col items-start">
        <legend className="mb-1 text-sm font-medium text-text-strong">سابقه‌ی صادرات</legend>
        <Radio name="exp" label="بله، صادرات داشته‌ایم" defaultChecked />
        <Radio name="exp" label="هنوز نه" />
      </fieldset>
      <div className="flex flex-col items-start">
        <Checkbox label="قوانین برنامه را خوانده‌ام" defaultChecked />
        <Switch label="اعلان پیامکی جلسه‌ها" defaultChecked />
        <Switch label="حالت فشرده" />
      </div>
      <Field id="f-dis" label="کد اقتصادی (غیرفعال)">
        <Input id="f-dis" disabled defaultValue="بعد از تأیید پرونده" />
      </Field>
    </Card>
  );
}

export function StatusAndBadges() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4 p-6">
        <h3 className="font-semibold">وضعیت (متن + نقطه، هرگز فقط رنگ)</h3>
        <div className="flex flex-wrap gap-2">
          <Badge dot>شروع نشده</Badge>
          <Badge dot tone="primary">در حال انجام</Badge>
          <Badge dot tone="warning">نیاز به اصلاح</Badge>
          <Badge dot tone="success">تأیید شد</Badge>
          <Badge dot tone="danger">رد شد</Badge>
        </div>
        <h3 className="pt-2 font-semibold">دسترسی بخش‌ها</h3>
        <div className="flex flex-wrap gap-2">
          <Badge tone="success">فعال</Badge>
          <Badge tone="primary">محدود</Badge>
          <Badge>پیش‌نمایش</Badge>
          <Badge><Lock className="size-3" aria-hidden /> قفل</Badge>
          <Badge>بایگانی</Badge>
        </div>
      </Card>
      <Card className="space-y-4 p-6">
        <h3 className="font-semibold">آواتار و پیشرفت</h3>
        <div className="flex items-center gap-3">
          <Avatar name="کوچ نمونه" />
          <Avatar name="منتور نمونه" size={32} />
          <div>
            <div className="font-semibold text-text-strong">کوچ نمونه</div>
            <div className="text-sm text-muted">کوچ برنامه‌ی نمونه</div>
          </div>
        </div>
        <ProgressBar label="تکمیل پروفایل شرکت" value={68} />
      </Card>
    </div>
  );
}

export function Phases() {
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-hero border border-transparent bg-ink-block p-6 text-on-ink dark:border-border-strong md:p-8">
        <div className="relative">
          <div className="text-sm text-white/70">فاز ۲ از ۴ · برنامه‌ی شتاب‌دهی نمونه</div>
          <div className="mt-1 text-2xl font-black text-white md:text-[30px]">شناخت بازار هدف</div>
          <ChevronSteps steps={PHASES} current={1} surface="ink" className="mt-6 hidden md:flex" />
          <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/15 md:hidden">
            <div className="h-full rounded-full bg-primary" style={{ width: '38%' }} />
          </div>
          <Button className="mt-6">ادامه‌ی کارهای این فاز <ArrowLeft aria-hidden /></Button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0 p-6">
          <h3 className="mb-4 font-semibold">مراحل شِورونی روی سطح روشن</h3>
          <ChevronSteps steps={['ثبت‌نام', 'ارزیابی', 'مصاحبه', 'پذیرش']} current={2} />
        </Card>
        <Card className="min-w-0 p-6">
          <h3 className="mb-4 font-semibold">نوار فاز فشرده (پنل‌ها)</h3>
          <PhaseBar steps={PHASES} current={1} />
        </Card>
      </div>
    </div>
  );
}

export function Data() {
  const rows = [
    { name: 'تکمیل تحلیل رقبای بازار هدف', owner: 'تیم بازاریابی', due: '۲ دی', files: 3, status: <Badge dot tone="primary">در حال انجام</Badge> },
    { name: 'ارسال گزارش ماهانه‌ی آذر', owner: 'مدیرعامل', due: '۶ دی', files: 0, status: <Badge dot>شروع نشده</Badge> },
    { name: 'بازبینی کاتالوگ محصول به انگلیسی', owner: 'تیم فروش', due: '۸ دی', files: 12, status: <Badge dot tone="warning">نیاز به اصلاح</Badge> },
    { name: 'ثبت برند در بازار هدف', owner: 'مدیرعامل', due: '۲۰ آذر', files: 5, status: <Badge dot tone="success">تأیید شد</Badge> },
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="وظایف انجام‌شده" value="۱۲ از ۲۰" hint="۴ وظیفه این هفته" marker={<ChevronMark className="size-4 text-accent" />} />
        <StatTile label="دوره‌های گذرانده" value="۳ از ۷" />
        <StatTile label="جلسه‌ی پیش رو" value="۲ جلسه" hint="نزدیک‌ترین: یکشنبه" />
      </div>
      <Card className="p-2">
        <Table>
          <THead>
            <tr>
              <TH>وظیفه</TH>
              <TH>مسئول</TH>
              <TH>مهلت</TH>
              <TH numeric>فایل‌ها</TH>
              <TH>وضعیت</TH>
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.name}>
                <TD className="font-medium text-text-strong">{r.name}</TD>
                <TD className="text-muted">{r.owner}</TD>
                <TD className="whitespace-nowrap text-muted">{r.due}</TD>
                <TD numeric>{r.files.toLocaleString('fa-IR')}</TD>
                <TD>{r.status}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}

export function Charts() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="min-w-0 p-6">
        <BarChart title="ساعت آموزش در ماه" labels={MONTHS} unit="ساعت" series={[{ name: 'این دوره', values: [12, 18, 15, 22, 9, 16] }, { name: 'میانگین برنامه', values: [10, 14, 16, 17, 12, 13] }]} />
      </Card>
      <Card className="min-w-0 p-6">
        <LineChart title="امتیاز آمادگی صادراتی" labels={MONTHS} target={{ label: 'هدف', value: 70 }} series={[{ name: 'امتیاز', values: [32, 41, 47, 55, 61, 66] }]} />
      </Card>
      <p className="text-[13px] text-muted lg:col-span-2">داده‌ها نمونه‌اند. رنگ نمودار از توکن‌های <span dir="ltr">--chart-1/2</span> می‌آید که با ابزار اعتبارسنجی پالت (کوررنگی و کنتراست) برای روشن و تیره بررسی شده‌اند.</p>
    </div>
  );
}

export function Feedback() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <Alert tone="info" icon={<Info />} title="فرم درخواست ذخیره شد">تغییرات به صورت خودکار ذخیره می‌شوند.</Alert>
        <Alert tone="success" icon={<CircleCheck />} title="گزارش ارسال شد">کوچ شما تا پایان هفته بازخورد می‌دهد.</Alert>
        <Alert tone="warning" icon={<TriangleAlert />} title="مهلت ارسال فردا تمام می‌شود" action={<Button size="sm" variant="secondary">ادامه</Button>}>دو بخش فرم هنوز کامل نیست.</Alert>
        <Alert tone="danger" icon={<CircleAlert />} title="بارگذاری فایل انجام نشد">حجم فایل بیشتر از ۲۰ مگابایت است.</Alert>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <DialogDemo />
        <span className="text-sm text-muted">پنجره‌ی تأیید برای کارهای برگشت‌ناپذیر</span>
      </div>
    </div>
  );
}

export function States() {
  return (
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
      <Card>
        <div className="space-y-3 p-5" aria-label="در حال بارگذاری">
          <Skeleton className="h-5 w-2/5" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="mt-4 h-10 w-1/3" />
        </div>
        <p className="border-t border-border px-5 py-3 text-[13px] text-muted">بارگذاری</p>
      </Card>
      <Card>
        <StatePanel icon={<Inbox />} title="هنوز وظیفه‌ای ندارید" description="وقتی کوچ برای شما وظیفه تعریف کند این‌جا می‌بینید." action={<Button size="sm" variant="secondary"><CalendarDays aria-hidden /> تقویم</Button>} />
        <p className="border-t border-border px-5 py-3 text-[13px] text-muted">خالی</p>
      </Card>
      <Card>
        <StatePanel tone="danger" icon={<CircleAlert />} title="بارگذاری نشد" description="ارتباط با سرور برقرار نشد. دوباره تلاش کنید." action={<Button size="sm" variant="secondary"><RefreshCw aria-hidden /> تلاش دوباره</Button>} />
        <p className="border-t border-border px-5 py-3 text-[13px] text-muted">خطا</p>
      </Card>
      <Card>
        <StatePanel tone="locked" icon={<Lock />} title="بعد از پذیرش باز می‌شود" description="این بخش برای شرکت‌های پذیرفته‌شده در برنامه فعال است." action={<Button size="sm"><FileText aria-hidden /> تکمیل درخواست</Button>} />
        <p className="border-t border-border px-5 py-3 text-[13px] text-muted">قفل</p>
      </Card>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Card className="p-6">
      <Tabs
        items={[
          { key: 'open', label: 'باز', count: 3, content: <p className="text-[15px] text-muted">سه وظیفه‌ی باز دارید. نزدیک‌ترین مهلت سه‌شنبه است.</p> },
          { key: 'review', label: 'در انتظار بازخورد', count: 1, content: <p className="text-[15px] text-muted">یک گزارش منتظر بازخورد کوچ است.</p> },
          { key: 'done', label: 'انجام‌شده', count: 12, content: <p className="text-[15px] text-muted">دوازده وظیفه انجام شده است.</p> },
        ]}
      />
    </Card>
  );
}
