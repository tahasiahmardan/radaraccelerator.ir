'use client';

import {
  PARTNER_LIMITS,
  PARTNER_REQUEST_KIND_LABELS,
  PARTNER_REQUEST_KINDS,
  PARTNER_REQUEST_STATUS_LABELS,
  PARTNER_STATUS_LABELS,
  PARTNER_STATUSES,
  type AdminPartnerView,
  type PartnerCategoryView,
  type PartnerRequestKind,
  type PartnerRequestStatus,
  type PartnerRequestView,
  type PartnerStatus,
} from '@radar/contracts';
import { Alert, Button, Card, Checkbox, Field, Input, Select, Textarea } from '@radar/ui';
import { Archive, ArchiveRestore, ImagePlus, LoaderCircle, Plus, Save, Send, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { PartnerLogo } from './bits';
import { adminPartnerHref, companyPartnerRequestHref } from './paths';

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

/** Company › ask the team to introduce the company or arrange contact (Company §13.5 C). */
export function PartnerRequestForm({ partnerId, partnerName }: { partnerId: string; partnerName: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<PartnerRequestKind>('introduction');
  const [need, setNeed] = useState('');
  const { errors, error, busy, run } = useSubmit();
  return (
    <Card id="request" className="scroll-mt-24 space-y-4 p-5 md:p-6">
      <div>
        <h2 className="text-lg font-semibold">درخواست معرفی یا تماس</h2>
        <p className="mt-1 text-sm leading-7 text-muted">{`نیاز خود را بنویسید تا تیم شتاب‌دهنده شما را به ${partnerName} معرفی کند یا تماس را هماهنگ کند. وضعیت درخواست همین‌جا دیده می‌شود.`}</p>
      </div>
      {error ? <Alert tone="danger" title={error} /> : null}
      <fieldset>
        <legend className="mb-2 text-[15px] font-medium">نوع درخواست</legend>
        <div className="flex flex-col gap-1 sm:flex-row sm:gap-6">
          {PARTNER_REQUEST_KINDS.map((k) => (
            <label key={k} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
              <input type="radio" name="partner-kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="size-5 accent-[var(--color-primary)]" />
              {PARTNER_REQUEST_KIND_LABELS[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="pr-need" label="شرح نیاز" required error={errors.need} hint="مثلاً نوع محموله، کشور مقصد، زمان و خدمتی که لازم دارید.">
        <Textarea id="pr-need" rows={5} value={need} maxLength={PARTNER_LIMITS.textMax} onChange={(e) => setNeed(e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button
          disabled={busy}
          aria-busy={busy}
          onClick={async () => {
            const r = await run(() => api<PartnerRequestView>('/workspace/company/partners/requests', { method: 'POST', body: { partnerId, kind, need } }));
            if (r) router.push(companyPartnerRequestHref(r.id));
          }}
        >
          {busy ? <Spin /> : <Send aria-hidden />} ارسال درخواست
        </Button>
      </div>
    </Card>
  );
}

type Draft = {
  name: string;
  summary: string;
  categoryIds: string[];
  services: string;
  countries: string;
  contactPerson: string;
  phone: string;
  email: string;
  website: string;
  channels: string;
  benefits: string;
  programIds: string[];
  status: PartnerStatus;
};

const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/** Admin › partner profile (Company §13.5 B). Only published partners reach companies. */
export function PartnerForm({ initial, categories, programs }: { initial: AdminPartnerView | null; categories: PartnerCategoryView[]; programs: { id: string; name: string }[] }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>({
    name: initial?.name ?? '',
    summary: initial?.summary ?? '',
    categoryIds: initial?.categories.map((c) => c.id) ?? [],
    services: initial?.services ?? '',
    countries: (initial?.countries ?? []).join('، '),
    contactPerson: initial?.contactPerson ?? '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    website: initial?.website ?? '',
    channels: initial?.channels ?? '',
    benefits: initial?.benefitsText ?? '',
    programIds: initial?.programIds ?? [],
    status: initial?.status ?? 'draft',
  });
  const [saved, setSaved] = useState(false);
  const { errors, error, busy, run } = useSubmit();
  const set = (p: Partial<Draft>) => {
    setD((x) => ({ ...x, ...p }));
    setSaved(false);
  };
  const usable = categories.filter((c) => !c.archived || d.categoryIds.includes(c.id));
  async function save() {
    const body = { ...d, countries: d.countries.split(/[،,\n]/).map((x) => x.trim()).filter(Boolean), version: initial?.version ?? null };
    const r = await run(() => api<AdminPartnerView>(initial ? `/admin/partners/${initial.id}` : '/admin/partners', { method: initial ? 'PUT' : 'POST', body }));
    if (!r) return;
    if (!initial) router.push(adminPartnerHref(r.id));
    else {
      setSaved(true);
      router.refresh();
    }
  }
  return (
    <Card className="space-y-6 p-5 md:p-6">
      {error ? <Alert tone="danger" title={error} /> : null}
      {saved ? <Alert tone="success" title="تغییرات ذخیره شد" /> : null}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">معرفی</h2>
        <Field id="pt-name" label="نام سازمان" required error={errors.name}>
          <Input id="pt-name" value={d.name} maxLength={PARTNER_LIMITS.nameMax} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field id="pt-summary" label="معرفی کوتاه" required error={errors.summary} hint="یک یا دو جمله؛ در کارت فهرست دیده می‌شود.">
          <Textarea id="pt-summary" rows={2} value={d.summary} maxLength={PARTNER_LIMITS.summaryMax} onChange={(e) => set({ summary: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-[15px] font-medium">دسته‌های خدمت <span className="text-danger" aria-hidden>*</span></legend>
          {errors.categoryIds ? <p className="mb-1 text-sm text-danger">{errors.categoryIds}</p> : null}
          <div className="grid gap-x-4 sm:grid-cols-2">
            {usable.map((c) => <Checkbox key={c.id} label={c.archived ? `${c.name} (بایگانی)` : c.name} checked={d.categoryIds.includes(c.id)} onChange={() => set({ categoryIds: toggle(d.categoryIds, c.id) })} />)}
          </div>
        </fieldset>
        <Field id="pt-services" label="شرح خدمات" required error={errors.services}>
          <Textarea id="pt-services" rows={5} value={d.services} maxLength={PARTNER_LIMITS.textMax} onChange={(e) => set({ services: e.target.value })} />
        </Field>
        <Field id="pt-countries" label="کشورها و مناطق تحت پوشش" optional error={errors.countries} hint="با ویرگول جدا کنید؛ شرکت‌ها با همین فهرست فیلتر می‌کنند.">
          <Input id="pt-countries" value={d.countries} onChange={(e) => set({ countries: e.target.value })} />
        </Field>
        <Field id="pt-benefits" label="شرایط ویژه برای شرکت‌های رادار" optional error={errors.benefits}>
          <Textarea id="pt-benefits" rows={3} value={d.benefits} maxLength={PARTNER_LIMITS.textMax} onChange={(e) => set({ benefits: e.target.value })} />
        </Field>
      </section>
      <section className="space-y-4 border-t border-border pt-5">
        <h2 className="text-lg font-semibold">راه‌های تماس</h2>
        <p className="-mt-2 text-sm text-muted">برای انتشار دست‌کم یکی از تلفن، ایمیل یا وب‌سایت لازم است.</p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="pt-person" label="رابط" optional error={errors.contactPerson}>
            <Input id="pt-person" value={d.contactPerson} onChange={(e) => set({ contactPerson: e.target.value })} />
          </Field>
          <Field id="pt-phone" label="تلفن" optional error={errors.phone}>
            <Input id="pt-phone" dir="ltr" inputMode="tel" className="text-start" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field id="pt-email" label="ایمیل" optional error={errors.email}>
            <Input id="pt-email" dir="ltr" type="email" className="text-start" value={d.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field id="pt-website" label="وب‌سایت" optional error={errors.website}>
            <Input id="pt-website" dir="ltr" type="url" placeholder="https://" className="text-start" value={d.website} onChange={(e) => set({ website: e.target.value })} />
          </Field>
        </div>
        <Field id="pt-channels" label="راه‌های ارتباطی دیگر" optional error={errors.channels} hint="مثلاً نشانی دفتر یا شبکه‌های رسمی.">
          <Textarea id="pt-channels" rows={2} value={d.channels} onChange={(e) => set({ channels: e.target.value })} />
        </Field>
      </section>
      <section className="space-y-4 border-t border-border pt-5">
        <h2 className="text-lg font-semibold">انتشار</h2>
        <fieldset>
          <legend className="mb-1 text-[15px] font-medium">برنامه‌ها</legend>
          <p className="mb-1 text-sm text-muted">اگر هیچ برنامه‌ای انتخاب نشود، شریک برای شرکت‌های همه‌ی برنامه‌ها دیده می‌شود.</p>
          {errors.programIds ? <p className="mb-1 text-sm text-danger">{errors.programIds}</p> : null}
          <div className="grid gap-x-4 sm:grid-cols-2">
            {programs.map((p) => <Checkbox key={p.id} label={p.name} checked={d.programIds.includes(p.id)} onChange={() => set({ programIds: toggle(d.programIds, p.id) })} />)}
          </div>
        </fieldset>
        <Field id="pt-status" label="وضعیت" required error={errors.status}>
          <Select id="pt-status" value={d.status} onChange={(e) => set({ status: e.target.value as PartnerStatus })}>
            {PARTNER_STATUSES.map((s) => <option key={s} value={s}>{PARTNER_STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
      </section>
      <div className="flex justify-end border-t border-border pt-5">
        <Button variant="accent" onClick={() => void save()} disabled={busy} aria-busy={busy}>{busy ? <Spin /> : <Save aria-hidden />} {initial ? 'ذخیره‌ی تغییرات' : 'ساختن شریک'}</Button>
      </div>
    </Card>
  );
}

/** Admin › partner logo: images only, up to PARTNER_LIMITS.logoMb; the previous file is kept. */
export function LogoCard({ partner }: { partner: AdminPartnerView }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const { error, busy, run } = useSubmit();
  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-lg font-semibold">لوگو</h2>
      <div className="flex items-center gap-4">
        <PartnerLogo key={partner.version} p={partner} scope="admin" size={72} />
        <p className="text-sm leading-7 text-muted">{`تصویر JPG، PNG یا WebP تا ${PARTNER_LIMITS.logoMb.toLocaleString('fa-IR')} مگابایت، با زمینه‌ی شفاف یا سفید.`}</p>
      </div>
      {error ? <Alert tone="danger" title={error} /> : null}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label="انتخاب تصویر لوگو"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = await run(() => apiUpload<AdminPartnerView>(`/admin/partners/${partner.id}/logo?name=${encodeURIComponent(f.name)}`, f));
          if (r) router.refresh();
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Spin /> : <ImagePlus aria-hidden />} {partner.hasLogo ? 'جایگزینی لوگو' : 'بارگذاری لوگو'}</Button>
        {partner.hasLogo ? (
          <Button variant="ghost" disabled={busy} onClick={async () => { if (await run(() => api(`/admin/partners/${partner.id}/logo/remove`, { method: 'POST' }))) router.refresh(); }}>
            <Trash2 aria-hidden /> برداشتن لوگو
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

/** Admin › configurable service categories (renamed, added, archived; never deleted). */
export function CategoryManager({ initial, canManage }: { initial: PartnerCategoryView[]; canManage: boolean }) {
  const router = useRouter();
  const [cats, setCats] = useState(initial);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const { errors, error, busy, run } = useSubmit();
  const done = (next: PartnerCategoryView[] | null) => {
    if (!next) return;
    setCats(next);
    setEditing(null);
    router.refresh();
  };
  return (
    <Card className="min-w-0 p-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold">دسته‌های خدمت</h2>
        <p className="mt-0.5 text-sm text-muted">شرکت‌ها با این دسته‌ها فیلتر می‌کنند. دسته‌ی بایگانی‌شده از فیلتر و کارت‌ها برداشته می‌شود.</p>
      </div>
      {error ? <div className="px-5 pt-4"><Alert tone="danger" title={error} /></div> : null}
      <ul className="divide-y divide-border">
        {cats.map((c) => (
          <li key={c.id} className="flex min-h-14 flex-wrap items-center gap-2 px-5 py-2">
            {editing?.id === c.id ? (
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <Input aria-label="نام دسته" className="min-w-0 flex-1" value={editing.name} maxLength={PARTNER_LIMITS.categoryMax} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} />
                <Button variant="accent" size="sm" disabled={busy} onClick={async () => done(await run(() => api<PartnerCategoryView[]>(`/admin/partners/categories/${c.id}`, { method: 'PUT', body: { name: editing.name } })))}>ذخیره</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>انصراف</Button>
              </div>
            ) : (
              <>
                <span className={c.archived ? 'flex-1 text-muted line-through' : 'flex-1'}>{c.name}</span>
                <span className="text-[13px] text-muted">{c.partners ? `${c.partners.toLocaleString('fa-IR')} شریک` : 'بدون شریک'}</span>
                {canManage ? (
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing({ id: c.id, name: c.name })}>تغییر نام</Button>
                    <Button size="sm" variant="ghost" aria-label={c.archived ? `بازگرداندن ${c.name}` : `بایگانی ${c.name}`} disabled={busy} onClick={async () => done(await run(() => api<PartnerCategoryView[]>(`/admin/partners/categories/${c.id}`, { method: 'PUT', body: { archived: !c.archived } })))}>
                      {c.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                    </Button>
                  </span>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>
      {canManage ? (
        <div className="flex flex-wrap items-end gap-2 border-t border-border px-5 py-4">
          <Field id="cat-new" label="دسته‌ی تازه" error={errors.name} className="min-w-0 flex-1">
            <Input id="cat-new" value={name} maxLength={PARTNER_LIMITS.categoryMax} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button
            variant="secondary"
            disabled={busy || name.trim().length < 2}
            onClick={async () => {
              const r = await run(() => api<PartnerCategoryView[]>('/admin/partners/categories', { method: 'POST', body: { name } }));
              if (r) setName('');
              done(r);
            }}
          >
            <Plus aria-hidden /> افزودن
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

const NEXT: PartnerRequestStatus[] = ['in_progress', 'introduced', 'closed'];

/** Admin › handle a request: status, a message the company reads and an internal note it never sees. */
export function RequestUpdateForm({ r }: { r: PartnerRequestView }) {
  const router = useRouter();
  const [status, setStatus] = useState<PartnerRequestStatus>(r.status === 'submitted' ? 'in_progress' : r.status);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const { errors, error, busy, run } = useSubmit();
  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-lg font-semibold">پیگیری درخواست</h2>
      {error ? <Alert tone="danger" title={error} /> : null}
      <Field id="ru-status" label="وضعیت" required error={errors.status}>
        <Select id="ru-status" value={status} onChange={(e) => setStatus(e.target.value as PartnerRequestStatus)}>
          {NEXT.map((s) => <option key={s} value={s}>{PARTNER_REQUEST_STATUS_LABELS[s]}</option>)}
        </Select>
      </Field>
      <Field id="ru-message" label="پیام برای شرکت" required={status === 'introduced' || status === 'closed'} optional={!(status === 'introduced' || status === 'closed')} error={errors.message} hint="شرکت این پیام را در درخواستش می‌بیند.">
        <Textarea id="ru-message" rows={3} value={message} maxLength={PARTNER_LIMITS.messageMax} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <Field id="ru-note" label="یادداشت داخلی" optional error={errors.note} hint="فقط تیم شتاب‌دهنده می‌بیند.">
        <Textarea id="ru-note" rows={2} value={note} maxLength={PARTNER_LIMITS.messageMax} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button
          disabled={busy}
          aria-busy={busy}
          onClick={async () => {
            if (await run(() => api<PartnerRequestView>(`/admin/partners/requests/${r.id}`, { method: 'POST', body: { status, message, note, version: r.version } }))) {
              setMessage('');
              setNote('');
              router.refresh();
            }
          }}
        >
          {busy ? <Spin /> : <Save aria-hidden />} ثبت پیگیری
        </Button>
      </div>
    </Card>
  );
}
