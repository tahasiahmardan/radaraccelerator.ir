import { ArrowLeft, Check, Download, Filter, ImageUp, MoreHorizontal, Plus, Search, ShieldCheck, Undo2 } from 'lucide-react';
import { Alert, Avatar, Badge, Button, Card, ChevronSteps, cn, Field, Input, Select, Switch, Table, TBody, TD, TH, THead, TR } from '@radar/ui';
import { SampleNote, WorkspaceShell, type Go } from './shells';

export function AdminUsersScreen({ go }: { go: Go }) {
  const users = [
    { n: 'مدیر نمونه', ph: '0912 000 0021', role: 'مدیر کل', s: <Badge dot tone="success">فعال</Badge>, last: 'امروز' },
    { n: 'مدیر مالی نمونه', ph: '0912 000 0022', role: 'مدیر · پروفایل مالی', s: <Badge dot tone="success">فعال</Badge>, last: 'دیروز' },
    { n: 'کوچ نمونه', ph: '0912 000 0011', role: 'کوچ', s: <Badge dot tone="success">فعال</Badge>, last: 'امروز' },
    { n: 'منتور نمونه', ph: '0912 000 0012', role: 'منتور و ارزیاب', s: <Badge dot tone="success">فعال</Badge>, last: '۳ روز پیش' },
    { n: 'عضو شورا نمونه', ph: '0912 000 0014', role: 'شورای راهبردی', s: <Badge dot>غیرفعال</Badge>, last: '۲ ماه پیش' },
    { n: 'شرکت نمونه ۱', ph: '0912 000 0001', role: 'شرکت · مالک حساب', s: <Badge dot tone="success">فعال</Badge>, last: 'امروز' },
  ];
  const perms = [
    ['برنامه‌ها و فعالیت‌ها', [1, 1, 1, 0, 0]],
    ['شرکت‌ها و CRM', [1, 1, 0, 0, 0]],
    ['مالی و پرداخت‌ها', [1, 0, 0, 0, 0]],
    ['وب‌سایت و محتوا', [1, 1, 1, 1, 0]],
  ] as const;
  return (
    <WorkspaceShell go={go} workspace="admin" current="admin-users" title="کاربران و دسترسی‌ها" subtitle="۱۴۲ کاربر · ۴ مدیر" actions={<><Button variant="secondary"><Download aria-hidden /> خروجی Excel</Button><Button><Plus aria-hidden /> کاربر جدید</Button></>}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
        <Card className="min-w-0 p-2">
          <div className="flex flex-wrap items-center gap-2 p-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input aria-label="جست‌وجوی کاربر" placeholder="نام یا شماره‌ی موبایل" className="h-10 ps-9" />
            </div>
            <Select aria-label="نقش" className="h-10 w-40" defaultValue="all"><option value="all">همه‌ی نقش‌ها</option><option>کوچ</option><option>منتور</option></Select>
            <Button variant="secondary" size="sm" className="h-10"><Filter aria-hidden /> وضعیت</Button>
          </div>
          <Table>
            <THead><tr><TH>کاربر</TH><TH>نقش</TH><TH>وضعیت</TH><TH>آخرین ورود</TH><TH><span className="sr-only">اقدام</span></TH></tr></THead>
            <TBody>
              {users.map((u, i) => (
                <TR key={u.n} className={cn(i === 1 && 'bg-primary-soft/60')}>
                  <TD><div className="flex items-center gap-3"><Avatar name={u.n} size={34} /><div><div className="font-medium text-text-strong">{u.n}</div><div className="text-xs text-muted" dir="ltr">{u.ph}</div></div></div></TD>
                  <TD className="text-muted">{u.role}</TD>
                  <TD>{u.s}</TD>
                  <TD className="whitespace-nowrap text-muted">{u.last}</TD>
                  <TD className="text-end"><Button size="icon" variant="ghost" aria-label={`گزینه‌های ${u.n}`}><MoreHorizontal aria-hidden /></Button></TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <div className="flex items-center justify-between px-3 py-3 text-sm text-muted"><span>۱ تا ۶ از ۱۴۲</span><div className="flex gap-1"><Button size="sm" variant="secondary">قبلی</Button><Button size="sm" variant="secondary">بعدی</Button></div></div>
        </Card>
        <Card className="h-fit">
          <div className="flex items-center gap-3 border-b border-border p-5"><Avatar name="مدیر مالی" size={40} /><div><div className="font-semibold text-text-strong">مدیر مالی نمونه</div><div className="text-sm text-muted">پروفایل: مدیر مالی</div></div></div>
          <div className="p-5">
            <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-link" aria-hidden /> دسترسی‌ها</h3><SampleNote /></div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="text-muted">{['بخش', 'دیدن', 'ساختن', 'ویرایش', 'مدیریت', 'تأیید'].map((h) => <th key={h} className="pb-2 text-start font-medium first:w-[40%]">{h}</th>)}</tr></thead>
                <tbody>
                  {perms.map(([m, v]) => (
                    <tr key={m} className="border-t border-border">
                      <td className="py-2.5 pe-2">{m}</td>
                      {v.map((on, j) => (
                        <td key={j} className="py-2.5"><span className={cn('flex size-6 items-center justify-center rounded-[6px] border', on ? 'border-primary bg-primary text-black' : 'border-border-strong')} aria-label={on ? 'دارد' : 'ندارد'}>{on ? <Check className="size-3.5" aria-hidden /> : null}</span></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[12.5px] text-muted">«مدیریت» شامل دیدن هم هست. همه‌ی تغییرات در گزارش رویدادها ثبت می‌شود.</p>
            <Button className="mt-4 w-full" variant="secondary">ویرایش دسترسی‌ها</Button>
          </div>
        </Card>
      </div>
    </WorkspaceShell>
  );
}

const WIZARD = ['اطلاعات کلی', 'تاریخ‌ها و ثبت‌نام', 'ظرفیت و قیمت', 'کارکنان و کوچ‌ها', 'مراحل پذیرش', 'دوره‌ها', 'بازبینی'];

export function ProgramBuilderScreen({ go }: { go: Go }) {
  const stages = [
    { n: 'بررسی رزومه', who: 'کوچ', on: true, form: 'فرم رزومه · نسخه‌ی ۳' },
    { n: 'مصاحبه‌ی اولیه', who: 'کوچ', on: true, form: 'فرم مصاحبه · نسخه‌ی ۲' },
    { n: 'ارزیابی زبان', who: 'ارزیاب', on: true, form: 'فرم زبان · نسخه‌ی ۱' },
    { n: 'ارزیابی دانش کسب‌وکار', who: 'منتور', on: true, form: 'فرم دانش کسب‌وکار · نسخه‌ی ۲' },
    { n: 'ارزیابی روان‌شناختی', who: 'ارزیاب', on: false, form: 'فقط زمینه، بدون امتیاز' },
    { n: 'مصاحبه‌ی شورای راهبردی', who: 'شورا', on: true, form: 'فرم شورا · نسخه‌ی ۴' },
  ];
  return (
    <WorkspaceShell go={go} workspace="admin" current="admin-program-builder" title="ساخت برنامه‌ی جدید" subtitle="برنامه‌ی شتاب‌دهی نمونه ۳ · پیش‌نویس" actions={<Button variant="secondary">ذخیره‌ی پیش‌نویس</Button>}>
      <div className="space-y-6">
        <Card className="overflow-x-auto p-4"><ChevronSteps steps={WIZARD} current={4} className="min-w-[760px]" /></Card>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <Card className="min-w-0 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">مراحل پذیرش این برنامه</h2>
              <SampleNote />
            </div>
            <p className="mt-1 text-sm text-muted">هر برنامه از همه‌ی مراحل استفاده نمی‌کند. ترتیب را با کشیدن عوض کنید.</p>
            <ol className="mt-5 space-y-2">
              {stages.map((s, i) => (
                <li key={s.n} className={cn('flex flex-wrap items-center gap-4 rounded-card border p-4', s.on ? 'border-border bg-surface' : 'border-dashed border-border-strong bg-surface-2/50')}>
                  <span className="cursor-grab text-muted" aria-hidden>⋮⋮</span>
                  <span className="text-xl font-black tabular text-primary">{(i + 1).toLocaleString('fa-IR')}</span>
                  <div className="min-w-0 flex-1">
                    <div className={cn('font-semibold', s.on ? 'text-text-strong' : 'text-muted')}>{s.n}</div>
                    <div className="text-sm text-muted">{s.who} · {s.form}</div>
                  </div>
                  <Switch label={s.on ? 'فعال' : 'غیرفعال'} defaultChecked={s.on} />
                </li>
              ))}
            </ol>
            <div className="mt-6 grid gap-5 border-t border-border pt-6 md:grid-cols-3">
              <Field id="t-acc" label="آستانه‌ی پذیرش" hint="میانگین کل از ۵">
                <Input id="t-acc" defaultValue="۳٫۵" aria-describedby="t-acc-hint" />
              </Field>
              <Field id="t-cond" label="آستانه‌ی پذیرش مشروط" hint="میانگین کل از ۵">
                <Input id="t-cond" defaultValue="۲٫۸" aria-describedby="t-cond-hint" />
              </Field>
              <Field id="t-rej" label="کمتر از آن" hint="نتیجه: رد">
                <Input id="t-rej" disabled defaultValue="رد" aria-describedby="t-rej-hint" />
              </Field>
            </div>
          </Card>
          <div className="space-y-6">
            <Card className="p-5">
              <h3 className="font-semibold">خلاصه‌ی برنامه</h3>
              <dl className="mt-4 space-y-3 text-sm">
                {[['ثبت‌نام', '۱ تا ۳۰ دی ۱۴۰۵'], ['شروع', 'بهمن ۱۴۰۵'], ['ظرفیت', '۲۰ شرکت'], ['کوچ‌ها', '۳ نفر'], ['مراحل پذیرش', '۵ از ۶ فعال']].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="font-medium text-text-strong">{v}</dd></div>
                ))}
              </dl>
            </Card>
            <Alert tone="warning" title="قبل از انتشار">فرم مصاحبه‌ی شورا هنوز آستانه‌ی وزن‌دهی ندارد.</Alert>
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-3"><Button variant="secondary">مرحله‌ی قبل</Button><Button>مرحله‌ی بعد: دوره‌ها <ArrowLeft aria-hidden /></Button></div>
      </div>
    </WorkspaceShell>
  );
}

function ColorRow({ label, hex, role, ok }: { label: string; hex: string; role: string; ok: string }) {
  return (
    <div className="flex items-center gap-4 border-b border-border py-4 last:border-b-0">
      <span className="size-11 shrink-0 rounded-control border border-border" style={{ background: hex }} aria-hidden />
      <div className="min-w-0 flex-1"><div className="font-semibold text-text-strong">{label}</div><div className="text-sm text-muted">{role}</div></div>
      <Input aria-label={`کد رنگ ${label}`} defaultValue={hex} dir="ltr" className="h-10 w-28 font-mono text-sm" />
      <Badge dot tone="success" className="hidden sm:inline-flex">{ok}</Badge>
    </div>
  );
}

export function BrandSettingsScreen({ go }: { go: Go }) {
  return (
    <WorkspaceShell go={go} workspace="admin" current="admin-brand" title="هویت بصری" subtitle="وب‌سایت و محتوا · روی هر شش بخش اعمال می‌شود" actions={<><Button variant="ghost"><Undo2 aria-hidden /> بازگشت به نسخه‌ی قبل</Button><Button>انتشار تغییرات</Button></>}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_420px]">
        <div className="min-w-0 space-y-6">
          <Card className="px-6 py-2">
            <h2 className="pt-4 text-lg font-semibold">رنگ‌ها</h2>
            <ColorRow label="آبی اصلی" hex="#35BDD1" role="دکمه‌ی اصلی، وضعیت فعال، نمودار" ok="متن مشکی ۹٫۴" />
            <ColorRow label="رنگ لینک" hex="#0C7685" role="متن آبی و لینک" ok="کنتراست ۵٫۱" />
            <ColorRow label="نارنجی" hex="#FFA62F" role="تأکید محدود" ok="متن مشکی ۱۰٫۷" />
            <ColorRow label="زمینه" hex="#FAF9F6" role="پس‌زمینه‌ی صفحه" ok="مناسب" />
          </Card>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">لوگو</h2>
            <p className="mt-1 text-sm text-muted">فایل SVG با زمینه‌ی شفاف. هر نسخه جای مشخص خودش را دارد.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[['افقی', 'سربرگ سایت'], ['عمودی', 'ورود و ثبت‌نام'], ['نوشتاری', 'فوتر'], ['نماد', 'فاوآیکن و منوی جمع‌شده']].map(([n, w]) => (
                <label key={n} className="flex cursor-pointer items-center gap-4 rounded-card border-2 border-dashed border-border-strong p-4 hover:bg-surface-2/60">
                  <span className="flex size-12 items-center justify-center rounded-[12px] bg-surface-2 text-muted"><ImageUp className="size-5" aria-hidden /></span>
                  <div><div className="font-semibold text-text-strong">{n}</div><div className="text-sm text-muted">{w}</div></div>
                  <input type="file" accept=".svg" className="sr-only" />
                </label>
              ))}
            </div>
          </Card>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">فونت</h2>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <Field id="b-font" label="خانواده‌ی فونت"><Select id="b-font" defaultValue="v"><option value="v">Vazirmatn</option><option>IRANSansX (نیاز به مجوز)</option></Select></Field>
              <Field id="b-num" label="ارقام"><Select id="b-num" defaultValue="fa"><option value="fa">فارسی (۱۲۳)</option><option>لاتین (123)</option></Select></Field>
            </div>
          </Card>
        </div>
        <div className="xl:sticky xl:top-24 xl:self-start">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3"><span className="text-sm font-semibold">پیش‌نمایش زنده</span><SampleNote /></div>
            <div className="relative overflow-hidden bg-primary p-6 text-black">
              <div className="relative">
                <div className="text-[22px] font-black text-black">صادرات را جدی شروع کنید</div>
                <span className="mt-4 inline-flex h-10 items-center rounded-control bg-black px-4 text-sm font-semibold text-white">شروع درخواست</span>
              </div>
            </div>
            <div className="space-y-3 p-5">
              <div className="flex gap-2"><Button size="sm">دکمه‌ی اصلی</Button><Button size="sm" variant="secondary">ثانویه</Button></div>
              <div className="flex gap-2"><Badge dot tone="primary">در حال انجام</Badge><Badge dot tone="success">تأیید شد</Badge></div>
              <span className="text-sm text-link underline underline-offset-4">نمونه‌ی لینک</span>
            </div>
          </Card>
          <p className="mt-3 text-[13px] text-muted">هر انتشار نسخه می‌خورد و قابل بازگشت است.</p>
        </div>
      </div>
    </WorkspaceShell>
  );
}
