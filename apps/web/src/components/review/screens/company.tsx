import Link from 'next/link';
import { ArrowLeft, CalendarDays, Check, CircleAlert, Clock, CloudCheck, FileText, Paperclip, Plus, Upload } from 'lucide-react';
import {
  Alert, Badge, Button, buttonVariants, Card, Checkbox, ChevronMark, ChevronSteps, cn, Field, Input, ProgressBar, Radio,
  Select, StatePanel, StatTile, Table, TBody, TD, TH, THead, TR, Tabs, Textarea,
} from '@radar/ui';
import { SampleNote, WorkspaceShell, type Go } from './shells';

const PHASES = ['آمادگی صادراتی', 'شناخت بازار هدف', 'ورود به بازار', 'توسعه و پایداری'];
const TASKS = [
  { t: 'تکمیل تحلیل رقبای بازار هدف', due: 'سه‌شنبه ۲ دی', type: 'وظیفه‌ی برنامه', from: 'کوچ نمونه', status: <Badge dot tone="primary">در حال انجام</Badge>, files: 3 },
  { t: 'ارسال گزارش ماهانه‌ی آذر', due: 'شنبه ۶ دی', type: 'گزارش دوره‌ای', from: 'برنامه', status: <Badge dot>شروع نشده</Badge>, files: 0 },
  { t: 'بازبینی کاتالوگ محصول به انگلیسی', due: 'دوشنبه ۸ دی', type: 'وظیفه‌ی برنامه', from: 'کوچ نمونه', status: <Badge dot tone="warning">نیاز به اصلاح</Badge>, files: 2 },
  { t: 'ثبت برند در بازار هدف', due: '۲۰ آذر', type: 'وظیفه‌ی برنامه', from: 'کوچ نمونه', status: <Badge dot tone="success">تأیید شد</Badge>, files: 5 },
];

export function CompanyDashboardScreen({ go }: { go: Go }) {
  return (
    <WorkspaceShell go={go} workspace="company" current="company-dashboard" title="سلام، خوش آمدید" subtitle="شرکت نمونه · برنامه‌ی شتاب‌دهی نمونه ۱ · شرکت‌کننده‌ی فعال">
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-hero border border-transparent bg-ink-block p-6 text-white dark:border-border-strong md:p-8">
          <div className="relative">
            <div className="text-sm text-white/70">فاز ۲ از ۴</div>
            <div className="mt-1 text-2xl font-black text-white md:text-[30px]">شناخت بازار هدف</div>
            <ChevronSteps steps={PHASES} current={1} surface="ink" className="mt-6 hidden md:flex" />
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/15 md:hidden"><div className="h-full rounded-full bg-primary" style={{ width: '38%' }} /></div>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link href={go('company-tasks')} className={buttonVariants()}>ادامه‌ی کارهای این فاز <ArrowLeft aria-hidden /></Link>
              <span className="text-sm text-white/70">۳ وظیفه‌ی باز · نزدیک‌ترین مهلت سه‌شنبه</span>
            </div>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile label="وظایف انجام‌شده" value="۱۲ از ۲۰" hint="۴ وظیفه این هفته" marker={<ChevronMark className="size-4 text-accent" />} />
          <StatTile label="دوره‌های گذرانده" value="۳ از ۷" hint="دوره‌ی بعدی: بازاریابی بین‌المللی" />
          <StatTile label="جلسه‌ی پیش رو" value="۲ جلسه" hint="نزدیک‌ترین: یکشنبه ۳۰ آذر" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="min-w-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="text-lg font-semibold">وظایف پیش رو</h2>
              <Link href={go('company-tasks')} className="text-sm text-link">همه‌ی وظایف</Link>
            </div>
            <ul className="divide-y divide-border">
              {TASKS.slice(0, 3).map((t) => (
                <li key={t.t}>
                  <Link href={go('company-tasks')} className="flex items-center gap-4 px-5 py-4 hover:bg-surface-2/60">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-text-strong">{t.t}</div>
                      <div className="mt-0.5 text-sm text-muted">مهلت: {t.due}</div>
                    </div>
                    {t.status}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <div className="min-w-0 space-y-6">
            <Card className="p-5">
              <h2 className="text-lg font-semibold">جلسات پیش رو</h2>
              <ul className="mt-4 space-y-4">
                {[['جلسه‌ی کوچینگ', 'کوچ نمونه · یکشنبه ۳۰ آذر، ساعت ۱۰'], ['منتورینگ صادرات', 'منتور نمونه · چهارشنبه ۳ دی، ساعت ۱۶']].map(([a, b]) => (
                  <li key={a} className="flex gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-link"><CalendarDays className="size-5" aria-hidden /></span>
                    <div><div className="font-medium text-text-strong">{a}</div><div className="text-sm text-muted">{b}</div></div>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-5">
              <h2 className="text-lg font-semibold">آخرین بازخورد کوچ</h2>
              <p className="mt-2 text-[15px] leading-8 text-muted">گزارش تحلیل بازار خوب پیش رفته است. بخش قیمت‌گذاری را با داده‌ی رقبا کامل کنید.</p>
            </Card>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}

const APP_STEPS = ['اطلاعات شرکت', 'تیم', 'محصول و بازار', 'مدارک', 'بازبینی و ارسال'];

export function ApplicationScreen({ go }: { go: Go }) {
  return (
    <WorkspaceShell
      go={go}
      workspace="company"
      current="company-application"
      title="فرم درخواست پذیرش"
      subtitle="برنامه‌ی شتاب‌دهی نمونه ۱ · مهلت ارسال ۳۰ دی"
      actions={<span className="inline-flex items-center gap-1.5 text-sm text-success"><CloudCheck className="size-4" aria-hidden /> پیش‌نویس ذخیره شد · ۱ دقیقه پیش</span>}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit p-4 lg:sticky lg:top-24">
          <ProgressBar label="تکمیل فرم" value={60} />
          <ol className="mt-5 space-y-1">
            {APP_STEPS.map((s, i) => (
              <li key={s} aria-current={i === 2 ? 'step' : undefined} className={cn('flex h-11 items-center gap-3 rounded-control px-2 text-[14.5px]', i === 2 && 'bg-primary-soft font-semibold text-text-strong')}>
                <span className={cn('flex size-6 items-center justify-center rounded-full text-xs', i < 2 ? 'bg-primary text-black' : i === 2 ? 'border-2 border-primary text-text-strong' : 'border border-border-strong text-muted')}>
                  {i < 2 ? <Check className="size-3.5" aria-hidden /> : (i + 1).toLocaleString('fa-IR')}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </Card>
        <div className="min-w-0 space-y-6">
          <Alert tone="info" icon={<CircleAlert />} title="فرم را مرحله‌به‌مرحله پر کنید">هر تغییر خودکار ذخیره می‌شود. بعد از ارسال، نسخه‌ی ارسال‌شده ثابت می‌ماند و ویرایش فقط با درخواست کوچ ممکن است.</Alert>
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">مرحله‌ی ۳: محصول و بازار</h2>
              <SampleNote />
            </div>
            <p className="mt-1 text-sm text-muted">سؤال‌های فرم در فرم‌ساز پنل مدیریت تعریف می‌شوند؛ این‌ها نمونه‌اند.</p>
            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <Field id="a-product" label="محصول اصلی برای صادرات" required>
                <Input id="a-product" defaultValue="شیرآلات ساختمانی" />
              </Field>
              <Field id="a-hs" label="کد تعرفه (HS)" optional hint="اگر می‌دانید وارد کنید.">
                <Input id="a-hs" dir="ltr" className="text-start" aria-describedby="a-hs-hint" />
              </Field>
              <Field id="a-market" label="بازار هدف اول" required>
                <Select id="a-market" defaultValue="n"><option value="n">کشورهای همسایه</option><option>اتحادیه‌ی اوراسیا</option></Select>
              </Field>
              <Field id="a-cap" label="ظرفیت تولید ماهانه" required error="عدد وارد کنید.">
                <Input id="a-cap" defaultValue="حدود" aria-invalid aria-describedby="a-cap-error" />
              </Field>
              <Field id="a-desc" label="چرا این بازار را انتخاب کرده‌اید؟" required className="md:col-span-2" hint="۵۰ تا ۵۰۰ کاراکتر.">
                <Textarea id="a-desc" aria-describedby="a-desc-hint" defaultValue="شناخت قبلی از بازار و نزدیکی جغرافیایی." />
              </Field>
              <fieldset className="flex flex-col items-start md:col-span-2">
                <legend className="mb-1 text-sm font-medium text-text-strong">سابقه‌ی صادرات <span className="text-danger" aria-hidden>*</span></legend>
                <Radio name="exp" label="بله، صادرات مستقیم داشته‌ایم" />
                <Radio name="exp" label="صادرات غیرمستقیم (از طریق واسطه)" defaultChecked />
                <Radio name="exp" label="هنوز نه" />
              </fieldset>
            </div>
          </Card>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">پیوست‌ها</h2>
            <label className="mt-4 flex cursor-pointer flex-col items-center rounded-card border-2 border-dashed border-border-strong px-6 py-8 text-center hover:bg-surface-2/60">
              <Upload className="size-6 text-muted" aria-hidden />
              <span className="mt-3 font-medium text-text-strong">کاتالوگ محصول را این‌جا بکشید یا انتخاب کنید</span>
              <span className="mt-1 text-sm text-muted">PDF یا تصویر، حداکثر ۲۰ مگابایت</span>
              <input type="file" className="sr-only" />
            </label>
            <div className="mt-4 flex items-center gap-3 rounded-control border border-border p-3">
              <Paperclip className="size-4 text-muted" aria-hidden />
              <span className="flex-1 truncate text-sm" dir="ltr">catalog-2026.pdf</span>
              <span className="text-xs text-muted">۴٫۲ مگابایت</span>
              <Button size="sm" variant="ghost">حذف</Button>
            </div>
          </Card>
          <div className="flex flex-wrap justify-between gap-3">
            <Button variant="secondary">مرحله‌ی قبل</Button>
            <Button>ذخیره و مرحله‌ی بعد <ArrowLeft aria-hidden /></Button>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}

export function TasksScreen({ go }: { go: Go }) {
  const table = (rows: typeof TASKS) =>
    rows.length ? (
      <Card className="p-2">
        <Table>
          <THead><tr><TH>وظیفه</TH><TH>نوع</TH><TH>تعریف‌کننده</TH><TH>مهلت</TH><TH numeric>پیوست</TH><TH>وضعیت</TH></tr></THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.t}>
                <TD className="font-medium text-text-strong">{r.t}</TD>
                <TD className="whitespace-nowrap text-muted">{r.type}</TD>
                <TD className="whitespace-nowrap text-muted">{r.from}</TD>
                <TD className="whitespace-nowrap text-muted">{r.due}</TD>
                <TD numeric>{r.files.toLocaleString('fa-IR')}</TD>
                <TD>{r.status}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    ) : (
      <Card><StatePanel icon={<FileText />} title="گزارشی در انتظار بازخورد نیست" description="بعد از ارسال گزارش، تا بازخورد کوچ این‌جا می‌ماند." /></Card>
    );
  return (
    <WorkspaceShell go={go} workspace="company" current="company-tasks" title="وظایف و گزارش‌دهی" subtitle="فاز ۲: شناخت بازار هدف" actions={<Button variant="secondary"><Plus aria-hidden /> ارسال گزارش</Button>}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <Tabs
            items={[
              { key: 'open', label: 'باز', count: 3, content: table(TASKS.slice(0, 3)) },
              { key: 'review', label: 'در انتظار بازخورد', count: 0, content: table([]) },
              { key: 'done', label: 'انجام‌شده', count: 12, content: table(TASKS.slice(3)) },
            ]}
          />
        </div>
        <Card className="h-fit p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold">بازبینی کاتالوگ محصول به انگلیسی</h2>
            <Badge dot tone="warning">نیاز به اصلاح</Badge>
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm text-muted"><Clock className="size-4" aria-hidden /> مهلت: دوشنبه ۸ دی</div>
          <div className="mt-5 rounded-card border border-[color-mix(in_oklab,var(--color-warning)_35%,transparent)] bg-warning-soft p-4 text-[14.5px] leading-7">
            <div className="font-semibold text-text-strong">بازخورد کوچ</div>
            ترجمه‌ی مشخصات فنی کامل نیست. جدول ابعاد را هم اضافه کنید.
          </div>
          <div className="mt-5 space-y-3">
            <Checkbox label="ترجمه‌ی مشخصات فنی" defaultChecked />
            <Checkbox label="جدول ابعاد" />
          </div>
          <Button className="mt-5 w-full"><Upload aria-hidden /> ارسال نسخه‌ی اصلاح‌شده</Button>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
