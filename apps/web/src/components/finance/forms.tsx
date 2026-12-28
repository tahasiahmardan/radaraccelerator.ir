'use client';

import {
  CHARGE_BASE_LABELS,
  CHARGE_BASES,
  DISCOUNT_AUDIENCE_LABELS,
  DISCOUNT_AUDIENCES,
  DISCOUNT_KIND_LABELS,
  DISCOUNT_KINDS,
  FINANCE_LIMITS,
  GATEWAY_PROVIDER_LABELS,
  GATEWAY_PROVIDERS,
  OFFERING_STATUS_LABELS,
  OFFERING_STATUSES,
  priceBreakdown,
  toAsciiDigits,
  type AdminDiscountsView,
  type Charge,
  type ChargeBase,
  type DiscountAudience,
  type DiscountCodeRow,
  type DiscountKind,
  type FinancePricingView,
  type FinanceSettingsView,
  type GatewayProvider,
  type OfferingRow,
  type OfferingStatus,
} from '@radar/contracts';
import { Alert, Button, Checkbox, Dialog, Field, Input, Select, Switch, Textarea } from '@radar/ui';
import { LoaderCircle, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDateTime, formatToman, toPersianDigits } from '@/lib/format';
import { discountHref } from './paths';

function useSubmit() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setErrors({});
    setError('');
    try {
      return await fn();
    } catch (x) {
      const e = x as ClientApiError;
      setErrors(e.fields ?? {});
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { errors, error, busy, run };
}

const Spin = () => <LoaderCircle className="animate-spin" aria-hidden />;

/** «۱۲۵٬۰۰۰» while typing; the server reads Persian digits and separators. */
export const groupDigits = (v: string) => {
  const d = toAsciiDigits(v).replace(/[^\d]/g, '');
  return d ? toPersianDigits(Number(d).toLocaleString('en-US').replace(/,/g, '٬')) : '';
};
const tomanText = (irr: number | null) => (irr === null ? '' : groupDigits(String(Math.round(irr / 10))));
const percentText = (bp: number | null) => (bp === null ? '' : toPersianDigits(String(bp / 100)).replace('.', '٫'));

function Suffixed({ suffix, children }: { suffix: string; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-muted">{suffix}</span>
    </div>
  );
}

// ─── Pricing ──────────────────────────────────────────────────────────────────

/** Edit one course's price and sale status (P-56). Each save is kept as history; orders keep their own price. */
export function PriceEditor({ row }: { row: OfferingRow }) {
  const router = useRouter();
  const id = `pr-${row.courseId.slice(0, 8)}`;
  const [open, setOpen] = useState(false);
  const [priceToman, setPrice] = useState(tomanText(row.priceIrr));
  const [status, setStatus] = useState<OfferingStatus>(row.status);
  const { errors, error, busy, run } = useSubmit();
  const reset = () => {
    setPrice(tomanText(row.priceIrr));
    setStatus(row.status);
  };
  async function save() {
    const r = await run(() => api<FinancePricingView>(`/admin/finance/pricing/${row.courseId}`, { method: 'PUT', body: { priceToman, status, version: row.version } }));
    if (!r) return;
    setOpen(false);
    router.refresh();
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => { reset(); setOpen(true); }} aria-label={`ویرایش قیمت ${row.courseTitle}`}>
        <Pencil aria-hidden /> ویرایش
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`قیمت «${row.courseTitle}»`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>انصراف</Button>
            <Button onClick={save} disabled={busy} aria-busy={busy}>{busy ? <Spin /> : <Save aria-hidden />} ذخیره</Button>
          </>
        }
      >
        <div className="space-y-4">
          {error ? <Alert tone="danger" title={error} /> : null}
          {row.courseStatus !== 'published' ? <Alert tone="warning" title="این دوره هنوز منتشر نشده است">تا انتشار دوره در مرکز آموزش، فقط می‌توانید قیمت را آماده کنید.</Alert> : null}
          <Field id={`${id}-price`} label="قیمت" hint="به تومان؛ سفارش‌های ثبت‌شده با قیمت خودشان می‌مانند." error={errors.priceToman}>
            <Suffixed suffix="تومان">
              <Input id={`${id}-price`} inputMode="numeric" className="pe-16 tabular" value={priceToman} onChange={(e) => setPrice(groupDigits(e.target.value))} />
            </Suffixed>
          </Field>
          <Field id={`${id}-status`} label="وضعیت فروش" error={errors.status}>
            <Select id={`${id}-status`} value={status} onChange={(e) => setStatus(e.target.value as OfferingStatus)}>
              {OFFERING_STATUSES.map((s) => <option key={s} value={s}>{OFFERING_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          {row.history.length ? (
            <div>
              <h3 className="text-sm font-semibold text-text-strong">تغییرهای اخیر</h3>
              <ul className="mt-2 divide-y divide-border rounded-[10px] border border-border text-[13.5px]">
                {row.history.map((h) => (
                  <li key={h.at} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 px-3 py-2">
                    <span className="text-text">{`${h.priceIrr === null ? 'بدون قیمت' : formatToman(h.priceIrr)}، ${OFFERING_STATUS_LABELS[h.status]}`}</span>
                    <span className="text-muted">{`${h.byName}، ${formatJalaliDateTime(new Date(h.at))}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Dialog>
    </>
  );
}

// ─── Tax and additional charges ──────────────────────────────────────────────

type ChargeDraft = { label: string; percent: string; base: ChargeBase; enabled: boolean };
const SAMPLE_IRR = 10_000_000;

export function ChargesEditor({ view }: { view: FinanceSettingsView }) {
  const router = useRouter();
  const editable = view.canConfigure;
  const [rows, setRows] = useState<ChargeDraft[]>(view.charges.items.map((c) => ({ label: c.label, percent: percentText(c.percentBp), base: c.base, enabled: c.enabled })));
  const [saved, setSaved] = useState(false);
  const { errors, error, busy, run } = useSubmit();
  const patch = (i: number, p: Partial<ChargeDraft>) => {
    setRows((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
    setSaved(false);
  };
  const preview: Charge[] = rows.map((r) => {
    const n = Number(toAsciiDigits(r.percent).replace(/[٫/]/g, '.'));
    return { label: r.label || 'بدون عنوان', percentBp: Number.isFinite(n) ? Math.round(n * 100) : 0, base: r.base, enabled: r.enabled };
  });
  const sample = priceBreakdown(SAMPLE_IRR, { kind: 'percent', percentBp: 1000, amountIrr: null, maxDiscountIrr: null }, preview);
  const fe = (i: number, k: string) => errors[`charges.${i}.${k}`];
  async function save() {
    const r = await run(() => api<FinanceSettingsView>('/admin/finance/settings/charges', { method: 'PUT', body: { charges: rows, version: view.charges.version } }));
    if (!r) return;
    setSaved(true);
    router.refresh();
  }
  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger" title={error} /> : null}
      {saved ? <Alert tone="success" title="تنظیمات مالیات ذخیره شد">از این پس در سفارش‌های تازه به کار می‌رود؛ سفارش‌های قبلی تغییر نمی‌کنند.</Alert> : null}
      {rows.length ? (
        <ol className="space-y-3">
          {rows.map((r, i) => (
            <li key={i} className="rounded-[12px] border border-border p-4">
              <div className="grid gap-3 md:grid-cols-[1.4fr_0.8fr_1.2fr]">
                <Field id={`ch-${i}-label`} label="عنوان" error={fe(i, 'label')}>
                  <Input id={`ch-${i}-label`} value={r.label} maxLength={FINANCE_LIMITS.chargeLabelMax} disabled={!editable} onChange={(e) => patch(i, { label: e.target.value })} />
                </Field>
                <Field id={`ch-${i}-percent`} label="درصد" error={fe(i, 'percent')}>
                  <Suffixed suffix="٪">
                    <Input id={`ch-${i}-percent`} inputMode="decimal" className="pe-10 tabular" value={r.percent} disabled={!editable} onChange={(e) => patch(i, { percent: e.target.value })} />
                  </Suffixed>
                </Field>
                <Field id={`ch-${i}-base`} label="محاسبه" error={fe(i, 'base')}>
                  <Select id={`ch-${i}-base`} value={r.base} disabled={!editable} onChange={(e) => patch(i, { base: e.target.value as ChargeBase })}>
                    {CHARGE_BASES.map((b) => <option key={b} value={b}>{CHARGE_BASE_LABELS[b]}</option>)}
                  </Select>
                </Field>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <Switch label="فعال" checked={r.enabled} disabled={!editable} onChange={(e) => patch(i, { enabled: e.target.checked })} />
                {editable ? (
                  <Button variant="ghost" size="sm" onClick={() => { setRows((xs) => xs.filter((_, j) => j !== i)); setSaved(false); }} aria-label={`حذف ردیف ${toPersianDigits(String(i + 1))}`}>
                    <Trash2 aria-hidden /> حذف ردیف
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">مالیات یا هزینه‌ی اضافی‌ای تعریف نشده است؛ مبلغ سفارش همان قیمت پس از تخفیف است.</p>
      )}
      {editable ? (
        <div className="flex flex-wrap justify-between gap-2">
          <Button variant="secondary" disabled={rows.length >= FINANCE_LIMITS.chargesMax} onClick={() => { setRows((xs) => [...xs, { label: rows.length ? '' : 'مالیات بر ارزش افزوده', percent: '', base: 'after_discount', enabled: true }]); setSaved(false); }}>
            <Plus aria-hidden /> ردیف تازه
          </Button>
          <Button variant="accent" onClick={save} disabled={busy} aria-busy={busy}>{busy ? <Spin /> : <Save aria-hidden />} ذخیره‌ی مالیات</Button>
        </div>
      ) : null}
      <div className="rounded-[12px] bg-surface-2 p-4">
        <h3 className="text-sm font-semibold text-text-strong">نمونه‌ی محاسبه</h3>
        <p className="mt-0.5 text-[13px] text-muted">دوره‌ای به قیمت {formatToman(SAMPLE_IRR)} با ۱۰٪ تخفیف:</p>
        <dl className="mt-3 space-y-1.5 text-sm">
          <Line label="قیمت پایه" value={formatToman(sample.baseIrr)} />
          <Line label="تخفیف" value={`− ${formatToman(sample.discountIrr)}`} />
          {sample.charges.map((c, i) => <Line key={i} label={`${c.label} (${percentText(c.percentBp)}٪)`} value={`+ ${formatToman(c.amountIrr)}`} />)}
          <div className="flex justify-between border-t border-border pt-1.5 font-semibold text-text-strong"><dt>مبلغ قابل پرداخت</dt><dd className="tabular">{formatToman(sample.totalIrr)}</dd></div>
        </dl>
      </div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular text-text">{value}</dd>
    </div>
  );
}

// ─── Payment gateway ──────────────────────────────────────────────────────────

export function GatewayEditor({ view }: { view: FinanceSettingsView }) {
  const router = useRouter();
  const g = view.gateway;
  const editable = view.canConfigure;
  const [enabled, setEnabled] = useState(g.enabled);
  const [provider, setProvider] = useState<GatewayProvider>(g.provider);
  const [merchantId, setMerchant] = useState(g.merchantId);
  const [saved, setSaved] = useState(false);
  const { errors, error, busy, run } = useSubmit();
  async function save() {
    const r = await run(() => api<FinanceSettingsView>('/admin/finance/settings/gateway', { method: 'PUT', body: { enabled, provider, merchantId, version: g.version } }));
    if (!r) return;
    setSaved(true);
    router.refresh();
  }
  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger" title={error} /> : null}
      {saved ? <Alert tone="success" title="تنظیمات درگاه ذخیره شد" /> : null}
      <Switch label="پرداخت آنلاین فعال است" checked={enabled} disabled={!editable} onChange={(e) => { setEnabled(e.target.checked); setSaved(false); }} />
      <Field id="gw-provider" label="درگاه" error={errors.provider} hint="تا انتخاب درگاه پرداخت واقعی، فقط درگاه آزمایشی در دسترس است؛ این درگاه پولی جابه‌جا نمی‌کند و روی سرور اصلی فعال نمی‌شود.">
        <Select id="gw-provider" value={provider} disabled={!editable} onChange={(e) => { setProvider(e.target.value as GatewayProvider); setSaved(false); }}>
          {GATEWAY_PROVIDERS.map((p) => <option key={p} value={p}>{GATEWAY_PROVIDER_LABELS[p]}</option>)}
        </Select>
      </Field>
      <Field id="gw-merchant" label="شناسه‌ی پذیرنده" optional error={errors.merchantId} hint="کلیدهای محرمانه‌ی درگاه فقط در تنظیمات سرور نگه داشته می‌شود و این‌جا وارد نمی‌شود.">
        <Input id="gw-merchant" dir="ltr" className="text-start" value={merchantId} disabled={!editable} maxLength={FINANCE_LIMITS.merchantMax} onChange={(e) => { setMerchant(e.target.value); setSaved(false); }} />
      </Field>
      {editable ? (
        <div className="flex justify-end">
          <Button variant={enabled !== g.enabled || provider !== g.provider || merchantId !== g.merchantId ? 'accent' : 'primary'} onClick={save} disabled={busy} aria-busy={busy}>{busy ? <Spin /> : <Save aria-hidden />} ذخیره‌ی درگاه</Button>
        </div>
      ) : null}
    </div>
  );
}

// ─── Discount codes ───────────────────────────────────────────────────────────

type DiscountDraft = {
  code: string;
  description: string;
  kind: DiscountKind;
  percent: string;
  amountToman: string;
  maxDiscountToman: string;
  validFrom: string;
  validTo: string;
  maxUses: string;
  oncePerCompany: boolean;
  audience: DiscountAudience;
  companyId: string;
  offeringIds: string[];
  active: boolean;
};

export function DiscountForm({ initial, options, canManage }: { initial: DiscountCodeRow | null; options: Pick<AdminDiscountsView, 'courses' | 'companies'>; canManage: boolean }) {
  const router = useRouter();
  const [d, setD] = useState<DiscountDraft>({
    code: initial?.code ?? '',
    description: initial?.description ?? '',
    kind: initial?.kind ?? 'percent',
    percent: percentText(initial?.percentBp ?? null),
    amountToman: tomanText(initial?.amountIrr ?? null),
    maxDiscountToman: tomanText(initial?.maxDiscountIrr ?? null),
    validFrom: initial?.validFrom ?? '',
    validTo: initial?.validTo ?? '',
    maxUses: initial?.maxUses ? toPersianDigits(String(initial.maxUses)) : '',
    oncePerCompany: initial?.oncePerCompany ?? true,
    audience: initial?.audience ?? 'all',
    companyId: initial?.company?.id ?? '',
    offeringIds: initial?.offerings.map((o) => o.courseId) ?? [],
    active: initial?.active ?? true,
  });
  const [saved, setSaved] = useState(false);
  const { errors, error, busy, run } = useSubmit();
  const set = (p: Partial<DiscountDraft>) => {
    setD((x) => ({ ...x, ...p }));
    setSaved(false);
  };
  const ro = !canManage;
  const courses = [...options.courses, ...(initial?.offerings ?? []).filter((o) => !options.courses.some((c) => c.courseId === o.courseId))];
  async function save() {
    const body = { ...d, version: initial?.version ?? 0 };
    const r = await run(() => api<DiscountCodeRow>(initial ? `/admin/finance/discounts/${initial.id}` : '/admin/finance/discounts', { method: initial ? 'PUT' : 'POST', body }));
    if (!r) return;
    if (!initial) router.push(`${discountHref(r.id)}?created=1`);
    else {
      setSaved(true);
      router.refresh();
    }
  }
  return (
    <div className="space-y-6">
      {error ? <Alert tone="danger" title={error} /> : null}
      {saved ? <Alert tone="success" title="کد تخفیف ذخیره شد" /> : null}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">کد و مقدار</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="dc-code" label="کد" required error={errors.code} hint="حروف لاتین، رقم و خط تیره؛ بزرگ و کوچک یکی است.">
            <Input id="dc-code" dir="ltr" className="text-start font-medium uppercase tracking-wide" value={d.code} disabled={ro} maxLength={FINANCE_LIMITS.codeMax} onChange={(e) => set({ code: e.target.value })} />
          </Field>
          <Field id="dc-kind" label="نوع تخفیف" error={errors.kind}>
            <Select id="dc-kind" value={d.kind} disabled={ro} onChange={(e) => set({ kind: e.target.value as DiscountKind })}>
              {DISCOUNT_KINDS.map((k) => <option key={k} value={k}>{DISCOUNT_KIND_LABELS[k]}</option>)}
            </Select>
          </Field>
          {d.kind === 'percent' ? (
            <>
              <Field id="dc-percent" label="درصد تخفیف" required error={errors.percent}>
                <Suffixed suffix="٪"><Input id="dc-percent" inputMode="decimal" className="pe-10 tabular" value={d.percent} disabled={ro} onChange={(e) => set({ percent: e.target.value })} /></Suffixed>
              </Field>
              <Field id="dc-cap" label="سقف تخفیف" optional error={errors.maxDiscountToman} hint="بیشترین مبلغی که این درصد کم می‌کند.">
                <Suffixed suffix="تومان"><Input id="dc-cap" inputMode="numeric" className="pe-16 tabular" value={d.maxDiscountToman} disabled={ro} onChange={(e) => set({ maxDiscountToman: groupDigits(e.target.value) })} /></Suffixed>
              </Field>
            </>
          ) : (
            <Field id="dc-amount" label="مبلغ تخفیف" required error={errors.amountToman} hint="بیشتر از قیمت سفارش کم نمی‌شود.">
              <Suffixed suffix="تومان"><Input id="dc-amount" inputMode="numeric" className="pe-16 tabular" value={d.amountToman} disabled={ro} onChange={(e) => set({ amountToman: groupDigits(e.target.value) })} /></Suffixed>
            </Field>
          )}
        </div>
        <Field id="dc-desc" label="توضیح داخلی" optional error={errors.description} hint="فقط مدیران می‌بینند؛ مثلاً برای چه کسی و به چه مناسبت.">
          <Textarea id="dc-desc" rows={2} value={d.description} disabled={ro} maxLength={FINANCE_LIMITS.descriptionMax} onChange={(e) => set({ description: e.target.value })} />
        </Field>
      </section>
      <section className="space-y-4 border-t border-border pt-5">
        <h2 className="text-lg font-semibold">اعتبار و سقف استفاده</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="dc-from" className="block text-sm font-medium text-text-strong">شروع اعتبار <span className="font-normal text-muted">(اختیاری)</span></label>
            <JalaliDateField id="dc-from" label="شروع اعتبار" value={d.validFrom} onChange={(v) => set({ validFrom: v })} invalid={!!errors.validFrom} />
            {errors.validFrom ? <p className="text-[13px] text-danger">{errors.validFrom}</p> : null}
          </div>
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="dc-to" className="block text-sm font-medium text-text-strong">پایان اعتبار <span className="font-normal text-muted">(اختیاری)</span></label>
            <JalaliDateField id="dc-to" label="پایان اعتبار" value={d.validTo} onChange={(v) => set({ validTo: v })} invalid={!!errors.validTo} />
            {errors.validTo ? <p className="text-[13px] text-danger">{errors.validTo}</p> : null}
          </div>
          <Field id="dc-uses" label="سقف کل استفاده" optional error={errors.maxUses} hint="خالی یعنی بدون سقف.">
            <Input id="dc-uses" inputMode="numeric" className="tabular" value={d.maxUses} disabled={ro} onChange={(e) => set({ maxUses: groupDigits(e.target.value) })} />
          </Field>
          <div className="flex items-end pb-1">
            <Checkbox label="هر شرکت فقط یک بار" checked={d.oncePerCompany} disabled={ro} onChange={(e) => set({ oncePerCompany: e.target.checked })} />
          </div>
        </div>
      </section>
      <section className="space-y-4 border-t border-border pt-5">
        <h2 className="text-lg font-semibold">چه کسی و برای چه دوره‌ای</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="dc-audience" label="گروه مشتری" error={errors.audience} hint="بر اساس سطح شرکت در زمان خرید.">
            <Select id="dc-audience" value={d.audience} disabled={ro} onChange={(e) => set({ audience: e.target.value as DiscountAudience })}>
              {DISCOUNT_AUDIENCES.map((a) => <option key={a} value={a}>{DISCOUNT_AUDIENCE_LABELS[a]}</option>)}
            </Select>
          </Field>
          <Field id="dc-company" label="فقط برای یک شرکت" optional error={errors.companyId}>
            <Select id="dc-company" value={d.companyId} disabled={ro} onChange={(e) => set({ companyId: e.target.value })}>
              <option value="">همه‌ی شرکت‌های گروه</option>
              {options.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1 text-[15px] font-medium">دوره‌ها</legend>
          <p className="mb-1 text-sm text-muted">اگر دوره‌ای انتخاب نشود، کد برای همه‌ی دوره‌های قیمت‌دار معتبر است.</p>
          {errors.offeringIds ? <p className="mb-1 text-sm text-danger">{errors.offeringIds}</p> : null}
          {courses.length ? (
            <div className="grid gap-x-4 sm:grid-cols-2">
              {courses.map((c) => (
                <Checkbox key={c.courseId} label={c.title} checked={d.offeringIds.includes(c.courseId)} disabled={ro} onChange={() => set({ offeringIds: d.offeringIds.includes(c.courseId) ? d.offeringIds.filter((x) => x !== c.courseId) : [...d.offeringIds, c.courseId] })} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">هنوز دوره‌ای قیمت ندارد.</p>
          )}
        </fieldset>
      </section>
      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <Switch label="کد فعال است" checked={d.active} disabled={ro} onChange={(e) => set({ active: e.target.checked })} />
        {canManage ? <Button variant="accent" onClick={save} disabled={busy} aria-busy={busy}>{busy ? <Spin /> : <Save aria-hidden />} {initial ? 'ذخیره‌ی تغییرات' : 'ساخت کد'}</Button> : null}
      </section>
    </div>
  );
}
