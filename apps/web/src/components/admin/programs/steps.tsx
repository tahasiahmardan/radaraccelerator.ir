'use client';

import {
  createProgramSchema,
  PROGRAM_STAFF_LABELS,
  PROGRAM_STAFF_ROLES,
  PROGRAM_STEP_LABELS,
  PROGRAM_STEPS,
  priceKindOf,
  programCapacitySchema,
  programGeneralSchema,
  programScheduleSchema,
  toAsciiDigits,
  ADMISSION_STAGE_LABELS,
  STAGE_EVALUATOR_LABELS,
  type AdminProgramDetail,
  type AdmissionSetupView,
  type PriceKind,
  type ProgramStaffRole,
  type ProgramStep,
  type StaffCandidate,
} from '@radar/contracts';
import { Alert, Avatar, Button, Dialog, Field, Input, Select, Textarea, cn } from '@radar/ui';
import { Check, CircleAlert, Plus, Trash2, TriangleAlert, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { FeaturedImageField, uploadFeaturedImage, type FeaturedImageSelection } from '@/components/admin/featured-image-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatNumber, toPersianDigits } from '@/lib/format';
import { dayRange, jalaliDay, priceText, programHref, setupHref } from './bits';
import { JalaliDateField } from './jalali-date-field';
import { StepCard, StepFooter, useWizard } from './wizard';

type Errors = Record<string, string | undefined>;

function nextHref(program: AdminProgramDetail, step: ProgramStep) {
  const next = PROGRAM_STEPS[PROGRAM_STEPS.indexOf(step) + 1];
  return next ? setupHref(program.id, next) : programHref(program.id);
}

/** Validation, saving and the leave-guard shared by every step. */
function useStep<T extends Record<string, unknown>>(opts: { url: string | null; method: 'PUT' | 'POST'; dirty: boolean; validate: () => { ok: true } | { ok: false; errors: Errors }; body: () => T | Promise<T> }) {
  const { register } = useWizard();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  async function save(): Promise<AdminProgramDetail | null> {
    setError(null);
    const v = opts.validate();
    if (!v.ok) {
      setErrors(v.errors);
      const first = Object.keys(v.errors)[0];
      if (first) document.getElementById(first)?.focus();
      return null;
    }
    setErrors({});
    setBusy(true);
    try {
      return await api<AdminProgramDetail>(opts.url!, { method: opts.method, body: await opts.body() });
    } catch (err) {
      const e = err as ClientApiError;
      if (e.status === 409 && !e.fields) setStale(true);
      else if (e.fields && Object.keys(e.fields).length) setErrors(e.fields);
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    register({ dirty: opts.dirty, save: async () => !!(await save()) });
    return () => register(null);
  });

  const banner = error ? (
    <Alert tone="danger" title={error}>
      {stale ? (
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => router.refresh()}>
          بارگذاری آخرین نسخه
        </Button>
      ) : null}
    </Alert>
  ) : null;

  return { busy, errors, setErrors, save, banner, router };
}

function issues(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }): Errors {
  const errs: Errors = {};
  for (const i of result.error?.issues ?? []) {
    const key = i.path.map(String).join('.');
    errs[key] ??= i.message;
    errs[String(i.path[0])] ??= i.message;
  }
  return errs;
}

const err = (errors: Errors, id: string) => ({ 'aria-invalid': !!errors[id] || undefined, 'aria-describedby': errors[id] ? `${id}-error` : undefined });

// ── 1. general ─────────────────────────────────────────────────────────────

export function GeneralStep({ program }: { program: AdminProgramDetail | null }) {
  const [title, setTitle] = useState(program?.title ?? '');
  const [slug, setSlug] = useState(program?.slug ?? '');
  const [summary, setSummary] = useState(program?.summary ?? '');
  const [description, setDescription] = useState(program?.description ?? '');
  const [eligibility, setEligibility] = useState<string[]>(program?.eligibility.length ? program.eligibility : ['']);
  const [cover, setCover] = useState<FeaturedImageSelection>(undefined);
  const raw = { title, slug, summary, description, eligibility };
  const dirty = cover !== undefined || (!program
    ? !!(title || slug || summary || description || eligibility.some(Boolean))
    : title !== program.title || slug !== (program.slug ?? '') || summary !== (program.summary ?? '') || description !== (program.description ?? '') || JSON.stringify(eligibility.filter(Boolean)) !== JSON.stringify(program.eligibility));
  const s = useStep({
    url: program ? `/admin/programs/${program.id}/general` : '/admin/programs',
    method: program ? 'PUT' : 'POST',
    dirty,
    validate: () => {
      const r = (program ? programGeneralSchema : createProgramSchema).safeParse({ ...raw, expectedUpdatedAt: program?.updatedAt ?? new Date().toISOString() });
      return r.success ? { ok: true } : { ok: false, errors: issues(r) };
    },
    body: async () => ({ ...raw, ...(program ? { expectedUpdatedAt: program.updatedAt } : {}), coverFileId: await uploadFeaturedImage(cover) }),
  });
  const e = s.errors;

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const saved = await s.save();
    if (!saved) return;
    s.router.push(program ? nextHref(saved, 'general') : setupHref(saved.id, 'schedule'));
    s.router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate>
      <StepCard title="اطلاعات کلی" description="نام و معرفی برنامه همان چیزی است که شرکت‌ها در سایت می‌بینند.">
        <div className="space-y-6">
          <Field id="title" label="نام برنامه" required error={e.title}>
            <Input id="title" value={title} onChange={(x) => setTitle(x.target.value)} maxLength={120} autoComplete="off" aria-required {...err(e, 'title')} />
          </Field>
          <Field id="slug" label="نشانی صفحه در سایت" optional error={e.slug} hint={e.slug ? undefined : 'خالی بماند، نشانی از شناسه‌ی برنامه ساخته می‌شود.'}>
            <div className="flex min-w-0 items-stretch overflow-hidden rounded-control border border-border bg-surface focus-within:ring-2 focus-within:ring-focus" dir="ltr">
              <span className="flex shrink-0 items-center border-e border-border bg-surface-2 px-3 text-sm text-muted">/programs/</span>
              <input
                id="slug"
                value={slug}
                onChange={(x) => setSlug(x.target.value)}
                placeholder="export-2027"
                className="h-11 min-w-0 flex-1 bg-transparent px-3 text-[15px] text-text outline-none placeholder:text-muted/60"
                autoComplete="off"
                spellCheck={false}
                {...err(e, 'slug')}
                aria-describedby={e.slug ? 'slug-error' : 'slug-hint'}
              />
            </div>
          </Field>
          <Field id="summary" label="خلاصه" error={e.summary} hint={e.summary ? undefined : `برای کارت برنامه و نتایج جست‌وجو؛ یک یا دو جمله. ${toPersianDigits(String(summary.length))} از ۳۰۰ نویسه.`}>
            <Textarea id="summary" rows={2} value={summary} onChange={(x) => setSummary(x.target.value)} maxLength={300} {...err(e, 'summary')} aria-describedby={e.summary ? 'summary-error' : 'summary-hint'} />
          </Field>
          <FeaturedImageField currentId={program?.coverFileId} selection={cover} onChange={setCover} disabled={s.busy} />
          <Field id="description" label="توضیح کامل" optional error={e.description} hint={e.description ? undefined : 'متن ساده؛ یک خط خالی بین پاراگراف‌ها.'}>
            <Textarea id="description" rows={8} value={description} onChange={(x) => setDescription(x.target.value)} maxLength={6000} {...err(e, 'description')} aria-describedby={e.description ? 'description-error' : 'description-hint'} />
          </Field>
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-text-strong">شرایط شرکت‌کنندگان <span className="font-normal text-muted">(اختیاری)</span></legend>
            <p className="text-[13px] text-muted">هر شرط یک خط؛ در صفحه‌ی برنامه به شکل فهرست تیک‌دار دیده می‌شود.</p>
            <ul className="space-y-2">
              {eligibility.map((line, i) => (
                <li key={i} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-primary" aria-hidden />
                  <Input
                    id={`eligibility.${i}`}
                    aria-label={`شرط ${toPersianDigits(String(i + 1))}`}
                    value={line}
                    maxLength={200}
                    onChange={(x) => setEligibility(eligibility.map((l, j) => (j === i ? x.target.value : l)))}
                    {...err(e, `eligibility.${i}`)}
                  />
                  <button type="button" onClick={() => setEligibility(eligibility.length > 1 ? eligibility.filter((_, j) => j !== i) : [''])} className="grid size-11 shrink-0 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-danger" aria-label={`حذف شرط ${toPersianDigits(String(i + 1))}`}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {e.eligibility ? <p id="eligibility-error" className="text-[13px] text-danger">{e.eligibility}</p> : null}
            {eligibility.length < 10 ? (
              <Button type="button" variant="ghost" onClick={() => setEligibility([...eligibility, ''])}>
                <Plus aria-hidden /> افزودن شرط
              </Button>
            ) : null}
          </fieldset>
          {s.banner}
          <StepFooter program={program} step="general" busy={s.busy} submitLabel={program ? undefined : 'ساخت پیش‌نویس و ادامه'} />
        </div>
      </StepCard>
    </form>
  );
}

// ── 2. schedule ────────────────────────────────────────────────────────────

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;

export function ScheduleStep({ program }: { program: AdminProgramDetail }) {
  const [startsOn, setStartsOn] = useState(program.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(program.endsOn ?? '');
  const [applyFrom, setApplyFrom] = useState(program.applyFrom ?? '');
  const [applyUntil, setApplyUntil] = useState(program.applyUntil ?? '');
  const raw = { startsOn, endsOn, applyFrom, applyUntil, expectedUpdatedAt: program.updatedAt };
  const dirty = startsOn !== (program.startsOn ?? '') || endsOn !== (program.endsOn ?? '') || applyFrom !== (program.applyFrom ?? '') || applyUntil !== (program.applyUntil ?? '');
  const s = useStep({
    url: `/admin/programs/${program.id}/schedule`,
    method: 'PUT',
    dirty,
    validate: () => {
      const r = programScheduleSchema.safeParse(raw);
      return r.success ? { ok: true } : { ok: false, errors: issues(r) };
    },
    body: () => raw,
  });
  const e = s.errors;
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const saved = await s.save();
    if (saved) s.router.push(nextHref(saved, 'schedule'));
  }
  const date = (id: string, label: string, value: string, set: (v: string) => void, hint?: string) => (
    <div className="space-y-1.5">
      <label id={`${id}-label`} htmlFor={id} className="block text-sm font-medium text-text-strong">{label}</label>
      <JalaliDateField id={id} label={label} value={value} onChange={set} invalid={!!e[id]} describedBy={e[id] ? `${id}-error` : hint ? `${id}-hint` : undefined} />
      {e[id] ? <p id={`${id}-error`} className="text-[13px] text-danger">{e[id]}</p> : hint ? <p id={`${id}-hint`} className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
  return (
    <form onSubmit={submit} noValidate>
      <StepCard title="تاریخ‌ها و ثبت‌نام" description="تاریخ‌ها شمسی وارد می‌شوند. تا انتشار، هر تاریخی را می‌توانید خالی بگذارید.">
        <div className="space-y-8">
          <section className="space-y-5">
            <h3 className="font-semibold">بازه‌ی ثبت‌نام</h3>
            <div className="grid max-w-[440px] gap-5 2xl:max-w-none 2xl:grid-cols-2">
              {date('applyFrom', 'شروع ثبت‌نام', applyFrom, setApplyFrom, 'از ابتدای همین روز.')}
              {date('applyUntil', 'پایان ثبت‌نام', applyUntil, setApplyUntil, 'تا پایان همین روز، به وقت تهران.')}
            </div>
            {applyFrom && applyUntil && applyUntil >= applyFrom ? (
              <p className="rounded-control bg-primary-soft px-4 py-3 text-sm text-link">ثبت‌نام {toPersianDigits(String(daysBetween(applyFrom, applyUntil)))} روز باز است: {dayRange(applyFrom, applyUntil)}.</p>
            ) : null}
          </section>
          <section className="space-y-5 border-t border-border pt-6">
            <h3 className="font-semibold">دوره‌ی برنامه</h3>
            <div className="grid max-w-[440px] gap-5 2xl:max-w-none 2xl:grid-cols-2">
              {date('startsOn', 'شروع برنامه', startsOn, setStartsOn)}
              {date('endsOn', 'پایان برنامه', endsOn, setEndsOn)}
            </div>
            {applyUntil && startsOn && applyUntil > startsOn ? (
              <Alert tone="warning" title="ثبت‌نام بعد از شروع برنامه بسته می‌شود">اگر عمدی است اشکالی ندارد؛ وگرنه پایان ثبت‌نام را پیش از {jalaliDay(startsOn)} بگذارید.</Alert>
            ) : null}
          </section>
          {s.banner}
          <StepFooter program={program} step="schedule" busy={s.busy} />
        </div>
      </StepCard>
    </form>
  );
}

// ── 3. capacity & price ────────────────────────────────────────────────────

const PRICE_OPTIONS: { kind: PriceKind; title: string; text: string }[] = [
  { kind: 'paid', title: 'پولی', text: 'مبلغ ثابت برای هر شرکت پذیرفته‌شده.' },
  { kind: 'free', title: 'رایگان', text: 'بدون هزینه برای شرکت‌ها.' },
  { kind: 'unset', title: 'هنوز تعیین نشده', text: 'بعداً مشخص می‌شود.' },
];

const groupDigits = (v: string) => {
  const d = toAsciiDigits(v).replace(/[^\d]/g, '');
  return d ? toPersianDigits(Number(d).toLocaleString('en-US').replace(/,/g, '٬')) : '';
};

export function CapacityStep({ program }: { program: AdminProgramDetail }) {
  const [capacity, setCapacity] = useState(program.capacity ? toPersianDigits(String(program.capacity)) : '');
  const [priceKind, setPriceKind] = useState<PriceKind>(priceKindOf(program.priceIrr));
  const [priceToman, setPriceToman] = useState(program.priceIrr ? groupDigits(String(program.priceIrr / 10)) : '');
  const raw = { capacity, priceKind, priceToman: priceKind === 'paid' ? priceToman : '', expectedUpdatedAt: program.updatedAt };
  const parsed = programCapacitySchema.safeParse(raw);
  const dirty =
    (parsed.success ? parsed.data.capacity : capacity) !== program.capacity ||
    priceKind !== priceKindOf(program.priceIrr) ||
    (priceKind === 'paid' && (parsed.success ? (parsed.data.priceToman ?? 0) * 10 : -1) !== program.priceIrr);
  const s = useStep({
    url: `/admin/programs/${program.id}/capacity`,
    method: 'PUT',
    dirty,
    validate: () => (parsed.success ? { ok: true } : { ok: false, errors: issues(parsed) }),
    body: () => raw,
  });
  const e = s.errors;
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const saved = await s.save();
    if (saved) s.router.push(nextHref(saved, 'capacity'));
  }
  return (
    <form onSubmit={submit} noValidate>
      <StepCard title="ظرفیت و قیمت" description="ظرفیت سقف شرکت‌هایی است که در این دوره پذیرفته می‌شوند.">
        <div className="space-y-8">
          <Field id="capacity" label="ظرفیت" error={e.capacity} hint={e.capacity ? undefined : 'تعداد شرکت یا تیم.'} className="max-w-xs">
            <div className="relative">
              <Input id="capacity" inputMode="numeric" value={capacity} onChange={(x) => setCapacity(toPersianDigits(toAsciiDigits(x.target.value).replace(/[^\d]/g, '')))} className="pe-16" {...err(e, 'capacity')} aria-describedby={e.capacity ? 'capacity-error' : 'capacity-hint'} />
              <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-muted">شرکت</span>
            </div>
          </Field>
          <div className="border-t border-border pt-6">
          <fieldset className="space-y-3">
            <legend className="mb-3 font-semibold">قیمت برنامه</legend>
            <div className="grid gap-3 md:grid-cols-3">
              {PRICE_OPTIONS.map((o) => (
                <label
                  key={o.kind}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-card border p-4 transition-colors',
                    priceKind === o.kind ? 'border-primary bg-primary-soft/60 ring-1 ring-primary' : 'border-border hover:border-border-strong',
                  )}
                >
                  <input type="radio" name="priceKind" value={o.kind} checked={priceKind === o.kind} onChange={() => setPriceKind(o.kind)} aria-label={o.title} aria-describedby={`price-${o.kind}-text`} className="mt-1 size-4 accent-[var(--color-primary)]" />
                  <span>
                    <span className="block font-medium text-text-strong">{o.title}</span>
                    <span id={`price-${o.kind}-text`} className="mt-0.5 block text-[13px] leading-6 text-muted">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>
            {priceKind === 'paid' ? (
              <Field id="priceToman" label="مبلغ" required error={e.priceToman} className="max-w-sm pt-2">
                <div className="relative">
                  <Input id="priceToman" inputMode="numeric" value={priceToman} onChange={(x) => setPriceToman(groupDigits(x.target.value))} className="pe-16 tabular" aria-required {...err(e, 'priceToman')} />
                  <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-muted">تومان</span>
                </div>
              </Field>
            ) : null}
            <p className="text-[13px] leading-6 text-muted">دریافت هزینه با راه‌اندازی درگاه پرداخت فعال می‌شود و تا آن موقع قیمت در سایت نمایش داده نمی‌شود. هر سفارش قیمت همان لحظه را نگه می‌دارد.</p>
          </fieldset>
          </div>
          {s.banner}
          <StepFooter program={program} step="capacity" busy={s.busy} />
        </div>
      </StepCard>
    </form>
  );
}

// ── 4. staff ───────────────────────────────────────────────────────────────

type Member = { userId: string; role: ProgramStaffRole; fullName: string; eligible: boolean };

export function StaffStep({ program, candidates }: { program: AdminProgramDetail; candidates: StaffCandidate[] }) {
  const initial: Member[] = program.staff.map((m) => ({ userId: m.id, role: m.role, fullName: m.fullName, eligible: m.eligible }));
  const [members, setMembers] = useState<Member[]>(initial);
  const key = (list: Member[]) => list.map((m) => `${m.role}:${m.userId}`).sort().join('|');
  const dirty = key(members) !== key(initial);
  const s = useStep({
    url: `/admin/programs/${program.id}/staff`,
    method: 'PUT',
    dirty,
    validate: () => ({ ok: true }),
    body: () => ({ staff: members.map((m) => ({ userId: m.userId, role: m.role })), expectedUpdatedAt: program.updatedAt }),
  });
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const saved = await s.save();
    if (saved) s.router.push(nextHref(saved, 'staff'));
  }
  return (
    <form onSubmit={submit} noValidate>
      <StepCard title="کارکنان و کوچ‌ها" description="فقط کسانی که نقش مربوط را در «کاربران و دسترسی‌ها» دارند اینجا دیده می‌شوند. کوچ‌های این برنامه با هم در فضای کوچینگ همین برنامه کار می‌کنند.">
        <div className="space-y-6">
          {PROGRAM_STAFF_ROLES.map((role) => (
            <StaffGroup
              key={role}
              role={role}
              members={members.filter((m) => m.role === role)}
              candidates={candidates.filter((c) => c.roles.includes(role) && !members.some((m) => m.role === role && m.userId === c.id))}
              onAdd={(c) => setMembers([...members, { userId: c.id, role, fullName: c.fullName, eligible: true }])}
              onRemove={(id) => setMembers(members.filter((m) => !(m.role === role && m.userId === id)))}
            />
          ))}
          {s.errors.staff ? <Alert tone="danger" title={s.errors.staff} /> : s.banner}
          <StepFooter program={program} step="staff" busy={s.busy} />
        </div>
      </StepCard>
    </form>
  );
}

function StaffGroup({ role, members, candidates, onAdd, onRemove }: { role: ProgramStaffRole; members: Member[]; candidates: StaffCandidate[]; onAdd: (c: StaffCandidate) => void; onRemove: (id: string) => void }) {
  const label = PROGRAM_STAFF_LABELS[role];
  const id = `add-${role}`;
  return (
    <section className="rounded-card border border-border p-4 md:p-5" aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${id}-title`} className="font-semibold">
          {label.many} <span className="font-normal text-muted">({formatNumber(members.length)})</span>
        </h3>
        <p className="text-[13px] text-muted">{label.hint}</p>
      </div>
      {members.length ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {members.map((m) => (
            <li key={m.userId} className={cn('flex items-center gap-2 rounded-full border py-1 ps-1 pe-1', m.eligible ? 'border-border bg-surface-2/60' : 'border-warning/50 bg-warning-soft')}>
              <Avatar name={m.fullName} size={28} />
              <span className="text-sm text-text-strong">{m.fullName}</span>
              {!m.eligible ? (
                <span className="flex items-center gap-1 text-xs text-warning" title="این حساب غیرفعال شده یا نقش لازم را ندارد">
                  <TriangleAlert className="size-3.5" aria-hidden /> بدون نقش لازم
                </span>
              ) : null}
              <button type="button" onClick={() => onRemove(m.userId)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-danger" aria-label={`برداشتن ${m.fullName} از ${label.many}`}>
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">هنوز کسی اضافه نشده است.</p>
      )}
      <div className="mt-4 max-w-sm">
        {candidates.length ? (
          <Select
            id={id}
            aria-label={`افزودن ${label.one}`}
            value=""
            onChange={(e) => {
              const c = candidates.find((x) => x.id === e.target.value);
              if (c) onAdd(c);
            }}
          >
            <option value="">+ افزودن {label.one}</option>
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
          </Select>
        ) : (
          <p className="text-[13px] text-muted">کس دیگری با نقش «{label.one === 'مسئول برنامه' ? 'مدیر' : label.one}» نیست.</p>
        )}
      </div>
    </section>
  );
}

// ── 5. review & publish ────────────────────────────────────────────────────

export function ReviewStep({ program: p, admission }: { program: AdminProgramDetail; admission: AdmissionSetupView | null }) {
  const { go, register } = useWizard();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    register(null);
  });
  const blocking = p.readiness.filter((r) => r.blocking);
  const advice = p.readiness.filter((r) => !r.blocking);
  const ready = blocking.every((r) => r.ok);
  // Admission gaps are advice until the jury workflow (4.2) needs them: they never block publishing.
  const admissionAdvice = admission
    ? admission.missing.length
      ? admission.missing.map((m, i) => ({ key: `admission-${i}`, label: m.message, ok: false, blocking: false }))
      : [{ key: 'admission', label: 'مراحل پذیرش و فرم‌های ارزیابی تعیین شده‌اند', ok: true, blocking: false }]
    : [];
  const staffLine = (role: ProgramStaffRole) => p.staff.filter((m) => m.role === role).map((m) => m.fullName).join('، ') || null;

  async function publish() {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/programs/${p.id}/status`, { method: 'PUT', body: { status: 'upcoming', expectedUpdatedAt: p.updatedAt } });
      router.push(`${programHref(p.id)}?published=1`);
      router.refresh();
    } catch (e) {
      setError((e as ClientApiError).message);
      setBusy(false);
      setConfirm(false);
    }
  }

  const section = (step: ProgramStep, rows: [string, ReactNode][]) => (
    <section className="border-b border-border py-5 first:pt-0 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{PROGRAM_STEP_LABELS[step]}</h3>
        <Button type="button" size="sm" variant="ghost" onClick={() => void go(setupHref(p.id, step))}>ویرایش</Button>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[140px_minmax(0,1fr)]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className={cn('min-w-0 break-words', v ? 'text-text-strong' : 'text-muted')}>{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <div className="space-y-6">
      <StepCard title="بازبینی و انتشار" description="همه‌ی تنظیمات یک‌جا. با انتشار، برنامه در سایت دیده می‌شود و ثبت‌نام در بازه‌ی تعیین‌شده باز است.">
        {section('general', [
          ['نام', p.title],
          ['نشانی', p.slug ? <span dir="ltr">/programs/{p.slug}</span> : null],
          ['خلاصه', p.summary],
          ['توضیح', p.description ? `${toPersianDigits(String(p.description.length))} نویسه` : null],
          ['شرایط', p.eligibility.length ? `${formatNumber(p.eligibility.length)} مورد` : null],
        ])}
        {section('schedule', [
          ['ثبت‌نام', dayRange(p.applyFrom, p.applyUntil)],
          ['شروع', jalaliDay(p.startsOn)],
          ['پایان', jalaliDay(p.endsOn)],
        ])}
        {section('capacity', [
          ['ظرفیت', p.capacity ? `${formatNumber(p.capacity)} شرکت` : null],
          ['قیمت', p.priceIrr === null ? null : priceText(p.priceIrr)],
        ])}
        {section('staff', PROGRAM_STAFF_ROLES.map((r) => [PROGRAM_STAFF_LABELS[r].many, staffLine(r)] as [string, ReactNode]))}
        {admission
          ? section(
              'admission',
              admission.stages
                .filter((st) => st.enabled)
                .map((st, i) => [
                  `${toPersianDigits(String(i + 1))}. ${ADMISSION_STAGE_LABELS[st.kind].label}`,
                  [st.form ? `${st.form.templateName} (نسخه‌ی ${toPersianDigits(String(st.form.number))})` : null, st.evaluatorRole ? STAGE_EVALUATOR_LABELS[st.evaluatorRole] : null]
                    .filter(Boolean)
                    .join(' · ') || null,
                ] as [string, ReactNode]),
            )
          : null}
      </StepCard>
      <StepCard title="آمادگی برای انتشار">
        <ul className="space-y-2.5">
          {[...blocking, ...advice, ...admissionAdvice].map((r) => (
            <li key={r.key} className="flex items-start gap-3 text-[15px]">
              {r.ok ? (
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success"><Check className="size-3.5" aria-hidden /></span>
              ) : (
                <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', r.blocking ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-muted')}><CircleAlert className="size-3.5" aria-hidden /></span>
              )}
              <span className={cn('flex-1', r.ok ? 'text-text' : 'text-text-strong')}>
                {r.label}
                <span className="sr-only">{r.ok ? ' (کامل)' : r.blocking ? ' (لازم)' : ' (پیشنهادی)'}</span>
              </span>
              {!r.ok ? <span className={cn('text-xs', r.blocking ? 'text-danger' : 'text-muted')}>{r.blocking ? 'لازم' : 'پیشنهادی'}</span> : null}
            </li>
          ))}
        </ul>
        {error ? <Alert tone="danger" className="mt-5" title={error} /> : null}
        <div className="mt-6 flex flex-wrap-reverse items-center justify-between gap-3 border-t border-border pt-5">
          <Button type="button" variant="secondary" onClick={() => void go(setupHref(p.id, 'admission'))}>مرحله‌ی قبل</Button>
          {p.status === 'draft' ? (
            <Button variant="accent" type="button" disabled={!ready} onClick={() => setConfirm(true)}>انتشار برنامه</Button>
          ) : (
            <Button type="button" onClick={() => router.push(programHref(p.id))}>بازگشت به صفحه‌ی برنامه</Button>
          )}
        </div>
        {p.status === 'draft' && !ready ? <p className="mt-3 text-[13px] text-muted">موارد «لازم» را کامل کنید تا انتشار فعال شود. موارد پیشنهادی مانع انتشار نیستند.</p> : null}
      </StepCard>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`انتشار «${p.title}»`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>انصراف</Button>
            <Button variant="accent" loading={busy} onClick={publish}>انتشار</Button>
          </>
        }
      >
        برنامه در صفحه‌ی برنامه‌های سایت دیده می‌شود و ثبت‌نام {dayRange(p.applyFrom, p.applyUntil)} باز است. تا پیش از شروع، می‌توانید آن را به پیش‌نویس برگردانید.
      </Dialog>
    </div>
  );
}
