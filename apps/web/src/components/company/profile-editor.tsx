'use client';

import {
  companyProfileSchema,
  EXPORT_STATUS_LABELS,
  EXPORT_STATUSES,
  LEGAL_KIND_LABELS,
  LEGAL_KINDS,
  PROFILE_CONTACT_FIELDS,
  profileCompletion,
  type CompanyProfile,
  type CompanyProfileView,
  type ExportStatus,
  type LegalKind,
  type TeamMember,
} from '@radar/contracts';
import { Alert, Button, Card, Field, Input, ProgressBar, Radio, Select, Textarea, cn } from '@radar/ui';
import { Check, Circle, Lock, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatSince, toPersianDigits } from '@/lib/format';

type Draft = {
  [K in keyof CompanyProfile]: K extends 'exportCountries' ? string[] : K extends 'legalKind' ? LegalKind : K extends 'exportStatus' ? ExportStatus | null : string;
};

const toDraft = (p: CompanyProfile): Draft => ({
  name: p.name,
  legalKind: p.legalKind,
  nationalId: toPersianDigits(p.nationalId ?? ''),
  registrationNo: toPersianDigits(p.registrationNo ?? ''),
  foundedYear: toPersianDigits(p.foundedYear ?? ''),
  city: p.city ?? '',
  sector: p.sector ?? '',
  products: p.products ?? '',
  businessModel: p.businessModel ?? '',
  domesticMarket: p.domesticMarket ?? '',
  exportStatus: p.exportStatus,
  exportCountries: p.exportCountries,
  exportNote: p.exportNote ?? '',
  phone: toPersianDigits(p.phone ?? ''),
  email: p.email ?? '',
  website: p.website ?? '',
  address: p.address ?? '',
  representativeId: p.representativeId ?? '',
});
const toInput = (d: Draft) => ({ ...d, representativeId: d.representativeId || null });

const SECTION_ANCHORS: Record<string, string> = { identity: 'sec-identity', activity: 'sec-activity', market: 'sec-market', contact: 'sec-contact' };

/**
 * Company profile (Company spec §13.2 A). One record for the whole platform; what may change is decided by
 * the server (`edit`): everything, contact details only (applicant, graduated; P-31) or nothing.
 */
export function ProfileEditor({ view, members }: { view: CompanyProfileView; members: TeamMember[] }) {
  const router = useRouter();
  const initial = useMemo(() => toDraft(view.profile), [view]);
  const [d, setD] = useState<Draft>(initial);
  const [country, setCountry] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);

  const parsed = companyProfileSchema.safeParse(toInput(d));
  const completion = parsed.success ? profileCompletion(parsed.data) : view.completion;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const locked = (k: keyof Draft) => view.edit === 'none' || (view.edit === 'contact' && !(PROFILE_CONTACT_FIELDS as readonly string[]).includes(k));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setSaved(false);
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const addCountry = () => {
    const c = country.trim();
    if (!c || d.exportCountries.includes(c)) return setCountry('');
    set('exportCountries', [...d.exportCountries, c]);
    setCountry('');
  };

  async function save() {
    setError(null);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
      setErrors(e);
      setError('چند فیلد را باید درست کنید؛ کنار هر کدام نوشته شده است.');
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api('/workspace/company/profile', { method: 'PUT', body: { profile: toInput(d), expectedUpdatedAt: view.updatedAt } });
      setSaved(true);
      router.refresh();
    } catch (err) {
      const x = err as ClientApiError;
      if (x.fields) setErrors(Object.fromEntries(Object.entries(x.fields).map(([k, v]) => [k.replace(/^profile\./, ''), v])));
      setError(x.status === 409 ? 'یکی از هم‌تیمی‌ها در این فاصله پروفایل را تغییر داده است. صفحه را دوباره باز کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  const text = (k: keyof Draft, label: string, opts: { hint?: string; ltr?: boolean; required?: boolean; optional?: boolean; inputMode?: 'numeric' | 'tel' | 'email' | 'url'; placeholder?: string; className?: string } = {}) => (
    <Field id={`p-${k}`} label={label} hint={opts.hint} required={opts.required} optional={opts.optional} error={errors[k]} className={opts.className}>
      <Input
        id={`p-${k}`}
        value={d[k] as string}
        disabled={locked(k)}
        dir={opts.ltr ? 'ltr' : undefined}
        inputMode={opts.inputMode}
        placeholder={opts.placeholder}
        className={opts.ltr ? 'text-start' : undefined}
        aria-invalid={!!errors[k] || undefined}
        onChange={(e) => set(k, e.target.value as never)}
      />
    </Field>
  );
  const area = (k: keyof Draft, label: string, hint: string, max: number) => (
    <Field id={`p-${k}`} label={label} error={errors[k]} hint={`${hint} ${toPersianDigits(String((d[k] as string).length))} از ${toPersianDigits(String(max))}.`}>
      <Textarea id={`p-${k}`} rows={4} value={d[k] as string} disabled={locked(k)} aria-invalid={!!errors[k] || undefined} onChange={(e) => set(k, e.target.value as never)} />
    </Field>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <form
        noValidate
        className="min-w-0 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {view.edit === 'contact' ? (
          <Alert tone="info" icon={<Lock />} title="پروفایل درخواست ثابت مانده است">
            این اطلاعات بخشی از درخواست ارسال‌شده‌ی شماست و فعلاً تغییر نمی‌کند. راه‌های تماس را هر وقت لازم بود به‌روز کنید.
          </Alert>
        ) : view.edit === 'none' ? (
          <Alert tone="info" icon={<Lock />} title="فقط دیدن">در این مرحله نمی‌توانید پروفایل را تغییر دهید.</Alert>
        ) : null}

        <Section id="sec-identity" title="هویت و اطلاعات ثبتی" text="نام و اطلاعات ثبتی همان‌طور که در مدارک رسمی آمده است.">
          {text('name', 'نام شرکت یا تیم', { required: true, className: 'md:col-span-2' })}
          <fieldset className="md:col-span-2">
            <legend className="mb-1 text-sm font-medium text-text-strong">نوع</legend>
            <div className="flex flex-wrap gap-x-6">
              {LEGAL_KINDS.map((k) => (
                <Radio key={k} name="legalKind" label={LEGAL_KIND_LABELS[k]} checked={d.legalKind === k} disabled={locked('legalKind')} onChange={() => { set('legalKind', k); if (k === 'team') set('nationalId', ''); }} />
              ))}
            </div>
          </fieldset>
          {d.legalKind === 'company' ? (
            <>
              {text('nationalId', 'شناسه‌ی ملی', { ltr: true, inputMode: 'numeric', hint: '۱۱ رقم.' })}
              {text('registrationNo', 'شماره‌ی ثبت', { ltr: true, optional: true })}
            </>
          ) : null}
          {text('foundedYear', 'سال شروع فعالیت', { ltr: true, inputMode: 'numeric', optional: true, placeholder: toPersianDigits('1398') })}
          {text('city', 'شهر')}
          {text('sector', 'صنعت و حوزه‌ی کاری', { hint: 'مثلاً صنایع غذایی، نساجی یا نرم‌افزار.', className: 'md:col-span-2' })}
        </Section>

        <Section id="sec-activity" title="محصولات و فعالیت" text="آن‌چه می‌سازید یا ارائه می‌دهید و این‌که چطور درآمد دارید.">
          <div className="space-y-5 md:col-span-2">
            {area('products', 'محصولات و خدمات', 'محصول یا خدمتی که برای صادرات در نظر دارید را هم بگویید.', 1500)}
            {area('businessModel', 'مدل کسب‌وکار و فعالیت‌ها', 'تولید، فروش، مشتریان اصلی و ظرفیت فعلی.', 1500)}
          </div>
        </Section>

        <Section id="sec-market" title="بازار و صادرات" text="وضعیت فعلی فروش در داخل و تجربه‌ی صادرات.">
          <div className="space-y-5 md:col-span-2">
            {area('domesticMarket', 'بازار داخلی', 'در کدام شهرها و به چه مشتریانی می‌فروشید.', 1500)}
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-text-strong">سابقه‌ی صادرات</legend>
              <div className="flex flex-col items-start">
                {EXPORT_STATUSES.map((s) => (
                  <Radio key={s} name="exportStatus" label={EXPORT_STATUS_LABELS[s]} checked={d.exportStatus === s} disabled={locked('exportStatus')} onChange={() => { set('exportStatus', s); if (s === 'none') set('exportCountries', []); }} />
                ))}
              </div>
            </fieldset>
            {d.exportStatus === 'direct' || d.exportStatus === 'indirect' ? (
              <>
                <Field id="p-country" label="کشورهای مقصد" error={errors.exportCountries} hint="نام کشور را بنویسید و Enter بزنید؛ حداکثر ۱۵ کشور.">
                  <div className="flex gap-2">
                    <Input
                      id="p-country"
                      value={country}
                      disabled={locked('exportCountries')}
                      onChange={(e) => setCountry(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCountry();
                        }
                      }}
                    />
                    <Button type="button" variant="secondary" disabled={locked('exportCountries') || !country.trim()} onClick={addCountry}>افزودن</Button>
                  </div>
                </Field>
                {d.exportCountries.length ? (
                  <ul className="flex flex-wrap gap-2" aria-label="کشورهای مقصد">
                    {d.exportCountries.map((c) => (
                      <li key={c} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 py-1 ps-3 pe-1 text-sm">
                        {c}
                        <button type="button" disabled={locked('exportCountries')} onClick={() => set('exportCountries', d.exportCountries.filter((x) => x !== c))} className="grid size-7 place-items-center rounded-full text-muted hover:bg-border hover:text-text disabled:opacity-50" aria-label={`حذف ${c}`}>
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {area('exportNote', 'توضیح صادرات', 'محصول صادرشده، حجم تقریبی یا واسطه‌ها، اگر بخواهید.', 1500)}
              </>
            ) : null}
          </div>
        </Section>

        <Section id="sec-contact" title="راه‌های تماس" text="کارشناسان رادار برای هماهنگی از این راه‌ها با شما تماس می‌گیرند.">
          {text('phone', 'تلفن ثابت', { ltr: true, inputMode: 'tel', placeholder: toPersianDigits('03132123456') })}
          {text('email', 'ایمیل شرکت', { ltr: true, inputMode: 'email', optional: true })}
          {text('website', 'وب‌سایت', { ltr: true, inputMode: 'url', optional: true, placeholder: 'https://' })}
          <Field id="p-representativeId" label="رابط شرکت با رادار" error={errors.representativeId} hint="یکی از اعضای تیم؛ اعضا را در زبانه‌ی «اعضای تیم» اضافه کنید.">
            <Select id="p-representativeId" value={d.representativeId} disabled={locked('representativeId')} onChange={(e) => set('representativeId', e.target.value)} aria-invalid={!!errors.representativeId || undefined}>
              <option value="">انتخاب کنید</option>
              {members.map((m) => <option key={m.userId} value={m.userId}>{m.title ? `${m.fullName} (${m.title})` : m.fullName}</option>)}
            </Select>
          </Field>
          <div className="md:col-span-2">{area('address', 'نشانی', 'شهر، خیابان و پلاک.', 300)}</div>
        </Section>

        {view.edit !== 'none' ? (
          <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-card md:border md:px-5">
            <div className={cn('text-sm', error ? 'text-danger' : 'text-muted')} role="status" aria-live="polite">
              {error ?? (saved ? <span className="text-success">ذخیره شد.</span> : dirty ? 'تغییرات ذخیره نشده‌اند.' : view.updatedBy ? `آخرین تغییر: ${view.updatedBy.fullName}، ${formatSince(new Date(view.updatedAt))}` : 'هنوز چیزی ذخیره نشده است.')}
            </div>
            <Button variant="accent" type="submit" loading={busy} disabled={!dirty}>ذخیره‌ی پروفایل</Button>
          </div>
        ) : null}
      </form>

      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <Card className="p-5">
          <ProgressBar label="تکمیل پروفایل" value={completion.percent} />
          <ul className="mt-5 space-y-1">
            {completion.sections.map((s) => (
              <li key={s.key}>
                <a href={`#${SECTION_ANCHORS[s.key]}`} className="flex min-h-11 items-center gap-3 rounded-control px-2 text-[14.5px] hover:bg-surface-2/60">
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', s.done ? 'bg-primary text-on-primary' : 'border border-border-strong text-muted')}>
                    {s.done ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-2 fill-current" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1 text-text-strong">{s.title}</span>
                  <span className="text-xs text-muted">{s.done ? 'کامل' : `${toPersianDigits(String(s.missing))} مورد`}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs leading-6 text-muted">پروفایل کامل اولین چیزی است که کارشناسان پذیرش می‌بینند. فرم درخواست هر برنامه جدا پر می‌شود.</p>
        </Card>
      </aside>
    </div>
  );
}

function Section({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-24 p-5 md:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{text}</p>
      <div className="mt-5 grid gap-5 md:grid-cols-2">{children}</div>
    </Card>
  );
}
