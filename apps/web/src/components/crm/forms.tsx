'use client';

import {
  CRM_CATEGORIES,
  CRM_CATEGORY_LABELS,
  CRM_ENTRY_LABELS,
  CRM_LIMITS,
  CRM_LOGGABLE_KINDS,
  CRM_STATUS_LABELS,
  CRM_STATUSES,
  FILE_KIND_EXTENSIONS,
  DOCUMENT_FILE_KINDS,
  tehranYmd,
  type CrmCategory,
  type CrmContactView,
  type CrmLoggableKind,
  type CrmPerson,
  type CrmRecordView,
  type CrmStatus,
} from '@radar/contracts';
import { Alert, Button, Card, Dialog, Field, Input, Select, Textarea } from '@radar/ui';
import { Archive, ArchiveRestore, FileUp, LoaderCircle, Mail, Pencil, Phone, Plus, Save, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { crmApi, crmHref, type CrmWorkspace } from './paths';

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
  const reset = () => {
    setErrors({});
    setError('');
  };
  return { errors, error, busy, run, reset };
}

const Spin = () => <LoaderCircle className="animate-spin" aria-hidden />;

type Draft = { name: string; category: CrmCategory | ''; status: CrmStatus; ownerId: string; summary: string; city: string; phone: string; email: string; website: string; address: string; nextFollowUp: string };

const draftOf = (r: CrmRecordView | null): Draft => ({
  name: r?.name ?? '',
  category: r?.category ?? '',
  status: r?.status ?? 'new',
  ownerId: r?.owner?.id ?? '',
  summary: r?.summary ?? '',
  city: r?.city ?? '',
  phone: r?.phone ?? '',
  email: r?.email ?? '',
  website: r?.website ?? '',
  address: r?.address ?? '',
  nextFollowUp: r?.nextFollowUp ?? '',
});

function RecordFields({ d, set, errors, owners, prefix }: { d: Draft; set: (p: Partial<Draft>) => void; errors: Record<string, string>; owners: CrmPerson[]; prefix: string }) {
  const id = (k: string) => `${prefix}-${k}`;
  return (
    <div className="space-y-5">
      <Field id={id('name')} label="نام سازمان یا شخص" required error={errors.name}>
        <Input id={id('name')} value={d.name} maxLength={CRM_LIMITS.nameMax} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id('category')} label="دسته‌ی رابطه" required error={errors.category}>
          <Select id={id('category')} value={d.category} onChange={(e) => set({ category: e.target.value as CrmCategory })}>
            <option value="" disabled>انتخاب کنید</option>
            {CRM_CATEGORIES.map((c) => <option key={c} value={c}>{CRM_CATEGORY_LABELS[c]}</option>)}
          </Select>
        </Field>
        <Field id={id('status')} label="وضعیت" required error={errors.status}>
          <Select id={id('status')} value={d.status} onChange={(e) => set({ status: e.target.value as CrmStatus })}>
            {CRM_STATUSES.map((s) => <option key={s} value={s}>{CRM_STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
        <Field id={id('owner')} label="مسئول پیگیری" optional error={errors.ownerId} hint="مدیران دارای مجوز مدیریت شرکت‌ها و کوچ‌ها.">
          <Select id={id('owner')} value={d.ownerId} onChange={(e) => set({ ownerId: e.target.value })}>
            <option value="">بدون مسئول</option>
            {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
        </Field>
        <Field id={id('next')} label="پیگیری بعدی" optional error={errors.nextFollowUp}>
          <JalaliDateField id={id('next')} label="تاریخ پیگیری بعدی" value={d.nextFollowUp} onChange={(ymd) => set({ nextFollowUp: ymd })} invalid={!!errors.nextFollowUp} />
        </Field>
      </div>
      <Field id={id('summary')} label="معرفی و زمینه‌ی رابطه" optional error={errors.summary}>
        <Textarea id={id('summary')} rows={3} value={d.summary} maxLength={CRM_LIMITS.textMax} onChange={(e) => set({ summary: e.target.value })} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id={id('city')} label="شهر یا کشور" optional error={errors.city}>
          <Input id={id('city')} value={d.city} maxLength={CRM_LIMITS.shortMax} onChange={(e) => set({ city: e.target.value })} />
        </Field>
        <Field id={id('phone')} label="تلفن" optional error={errors.phone}>
          <Input id={id('phone')} dir="ltr" inputMode="tel" className="text-start" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field id={id('email')} label="ایمیل" optional error={errors.email}>
          <Input id={id('email')} dir="ltr" type="email" className="text-start" value={d.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field id={id('website')} label="وب‌سایت" optional error={errors.website}>
          <Input id={id('website')} dir="ltr" type="url" placeholder="https://" className="text-start" value={d.website} onChange={(e) => set({ website: e.target.value })} />
        </Field>
      </div>
      <Field id={id('address')} label="نشانی" optional error={errors.address}>
        <Input id={id('address')} value={d.address} maxLength={CRM_LIMITS.shortMax} onChange={(e) => set({ address: e.target.value })} />
      </Field>
    </div>
  );
}

/** New relationship (Admin §6.2): opens the record once saved. */
export function NewRecordForm({ ws, owners }: { ws: CrmWorkspace; owners: CrmPerson[] }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(draftOf(null));
  const { errors, error, busy, run } = useSubmit();
  return (
    <Card className="space-y-6 p-5 md:p-6">
      {error ? <Alert tone="danger" title={error} /> : null}
      <RecordFields d={d} set={(p) => setD((x) => ({ ...x, ...p }))} errors={errors} owners={owners} prefix="crm-new" />
      <div className="flex justify-end border-t border-border pt-5">
        <Button variant="accent"
          disabled={busy}
          aria-busy={busy}
          onClick={async () => {
            const r = await run(() => api<{ id: string }>(crmApi(ws), { method: 'POST', body: d }));
            if (r) router.push(crmHref(ws, r.id));
          }}
        >
          {busy ? <Spin /> : <Save aria-hidden />} ثبت رابطه
        </Button>
      </div>
    </Card>
  );
}

/** Edit the record's fields in a dialog; each change lands in the history. */
export function EditRecord({ ws, record }: { ws: CrmWorkspace; record: CrmRecordView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Draft>(draftOf(record));
  const { errors, error, busy, run, reset } = useSubmit();
  return (
    <>
      <Button variant="secondary" onClick={() => { setD(draftOf(record)); reset(); setOpen(true); }}><Pencil aria-hidden /> ویرایش اطلاعات</Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="ویرایش رابطه"
        className="max-h-[92vh] w-[min(720px,calc(100vw-32px))] overflow-y-auto"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>انصراف</Button>
            <Button
              disabled={busy}
              aria-busy={busy}
              onClick={async () => {
                if (await run(() => api<CrmRecordView>(`${crmApi(ws)}/${record.id}`, { method: 'PUT', body: { ...d, version: record.version } }))) {
                  setOpen(false);
                  router.refresh();
                }
              }}
            >
              {busy ? <Spin /> : <Save aria-hidden />} ذخیره
            </Button>
          </>
        }
      >
        {error ? <Alert tone="danger" title={error} className="mb-4" /> : null}
        <RecordFields d={d} set={(p) => setD((x) => ({ ...x, ...p }))} errors={errors} owners={record.owners} prefix="crm-edit" />
      </Dialog>
    </>
  );
}

type FollowUp = 'keep' | 'set' | 'clear';

/** Log a note, call, meeting or email, and optionally move the next follow-up date in the same step. */
export function LogEntryForm({ ws, record }: { ws: CrmWorkspace; record: CrmRecordView }) {
  const router = useRouter();
  const today = tehranYmd(new Date());
  const [kind, setKind] = useState<CrmLoggableKind>('note');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [occurredOn, setOccurredOn] = useState(today);
  const [follow, setFollow] = useState<FollowUp>('keep');
  const [next, setNext] = useState('');
  const [done, setDone] = useState(false);
  const { errors, error, busy, run } = useSubmit();
  return (
    <Card role="region" aria-labelledby="crm-log-title" className="space-y-4 p-5 md:p-6">
      <h2 id="crm-log-title" className="text-lg font-semibold">ثبت پیگیری یا ارتباط</h2>
      {error ? <Alert tone="danger" title={error} /> : null}
      {done ? <Alert tone="success" title="در تاریخچه ثبت شد" /> : null}
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-text-strong">نوع</legend>
        <div className="flex flex-wrap gap-2">
          {CRM_LOGGABLE_KINDS.map((k) => (
            <label key={k} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border px-3 text-[15px] has-[:checked]:border-primary has-[:checked]:bg-primary-soft">
              <input type="radio" name="crm-kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="size-4 accent-[var(--color-primary)]" />
              {CRM_ENTRY_LABELS[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <Field id="crm-subject" label="موضوع" required error={errors.subject}>
          <Input id="crm-subject" value={subject} maxLength={CRM_LIMITS.subjectMax} onChange={(e) => { setSubject(e.target.value); setDone(false); }} />
        </Field>
        <Field id="crm-when" label="تاریخ" required error={errors.occurredOn}>
          <JalaliDateField id="crm-when" label="تاریخ ارتباط" value={occurredOn} onChange={(ymd) => setOccurredOn(ymd || today)} invalid={!!errors.occurredOn} />
        </Field>
      </div>
      <Field id="crm-body" label="شرح" optional error={errors.body} hint="آنچه گفته شد، توافق‌ها و قدم بعدی.">
        <Textarea id="crm-body" rows={4} value={body} maxLength={CRM_LIMITS.textMax} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="crm-follow" label="پیگیری بعدی">
          <Select id="crm-follow" value={follow} onChange={(e) => setFollow(e.target.value as FollowUp)}>
            <option value="keep">{record.nextFollowUp ? 'همان تاریخ قبلی بماند' : 'بدون تاریخ پیگیری'}</option>
            <option value="set">تعیین تاریخ تازه</option>
            {record.nextFollowUp ? <option value="clear">برداشتن تاریخ پیگیری</option> : null}
          </Select>
        </Field>
        {follow === 'set' ? (
          <Field id="crm-next" label="تاریخ پیگیری بعدی" required error={errors.nextFollowUp}>
            <JalaliDateField id="crm-next" label="تاریخ پیگیری بعدی" value={next} onChange={setNext} invalid={!!errors.nextFollowUp} />
          </Field>
        ) : null}
      </div>
      <div className="flex justify-end">
        <Button
          disabled={busy || (follow === 'set' && !next)}
          aria-busy={busy}
          onClick={async () => {
            const nextFollowUp = follow === 'set' ? next : follow === 'clear' ? 'clear' : '';
            if (await run(() => api<CrmRecordView>(`${crmApi(ws)}/${record.id}/entries`, { method: 'POST', body: { kind, subject, body, occurredOn, nextFollowUp } }))) {
              setSubject('');
              setBody('');
              setFollow('keep');
              setNext('');
              setDone(true);
              router.refresh();
            }
          }}
        >
          {busy ? <Spin /> : <Plus aria-hidden /> } ثبت در تاریخچه
        </Button>
      </div>
    </Card>
  );
}

const ACCEPT = DOCUMENT_FILE_KINDS.flatMap((k) => FILE_KIND_EXTENSIONS[k]).join(',');

/** Attach a document (PDF, image, Word, Excel, PowerPoint); it becomes a «document» entry of the history. */
export function DocumentUpload({ ws, recordId }: { ws: CrmWorkspace; recordId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [subject, setSubject] = useState('');
  const { error, busy, run } = useSubmit();
  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-lg font-semibold">افزودن سند</h2>
      <p className="text-sm text-muted">{`PDF، تصویر، Word، Excel یا PowerPoint تا ${CRM_LIMITS.documentMb.toLocaleString('fa-IR')} مگابایت؛ مثلاً تفاهم‌نامه یا صورت‌جلسه.`}</p>
      {error ? <Alert tone="danger" title={error} /> : null}
      <Field id="crm-doc-subject" label="عنوان سند" required>
        <Input id="crm-doc-subject" value={subject} maxLength={CRM_LIMITS.subjectMax} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <input
        ref={input}
        id="crm-doc-file"
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label="انتخاب فایل سند"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = await run(() => apiUpload<CrmRecordView>(`${crmApi(ws)}/${recordId}/documents?name=${encodeURIComponent(f.name)}&subject=${encodeURIComponent(subject.trim())}`, f));
          if (r) {
            setSubject('');
            router.refresh();
          }
        }}
      />
      <Button variant="secondary" disabled={busy || subject.trim().length < 2} onClick={() => input.current?.click()}>{busy ? <Spin /> : <FileUp aria-hidden />} انتخاب فایل و بارگذاری</Button>
    </Card>
  );
}

type ContactDraft = { name: string; title: string; phone: string; email: string; note: string };
const emptyContact: ContactDraft = { name: '', title: '', phone: '', email: '', note: '' };

/** People at the organization; archived instead of deleted. */
export function ContactsCard({ ws, record }: { ws: CrmWorkspace; record: CrmRecordView }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string | null; d: ContactDraft } | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const { errors, error, busy, run, reset } = useSubmit();
  const active = record.contactList.filter((c) => !c.archived);
  const archived = record.contactList.filter((c) => c.archived);
  const set = (p: Partial<ContactDraft>) => setEditing((x) => (x ? { ...x, d: { ...x.d, ...p } } : x));
  async function save() {
    if (!editing) return;
    const path = editing.id ? `${crmApi(ws)}/${record.id}/contacts/${editing.id}` : `${crmApi(ws)}/${record.id}/contacts`;
    if (await run(() => api<CrmRecordView>(path, { method: editing.id ? 'PUT' : 'POST', body: editing.d }))) {
      setEditing(null);
      router.refresh();
    }
  }
  async function toggleArchive(c: CrmContactView) {
    if (await run(() => api<CrmRecordView>(`${crmApi(ws)}/${record.id}/contacts/${c.id}`, { method: 'PUT', body: { name: c.name, title: c.title, phone: c.phone, email: c.email, note: c.note, archived: !c.archived } }))) router.refresh();
  }
  const row = (c: CrmContactView) => (
    <li key={c.id} className="flex items-start gap-3 py-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted"><UserRound className="size-4" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <div className={c.archived ? 'font-medium text-muted line-through' : 'font-medium'}>{c.name}</div>
        {c.title ? <div className="text-[13px] text-muted">{c.title}</div> : null}
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {c.phone ? <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} dir="ltr" className="inline-flex items-center gap-1 text-link hover:underline"><Phone className="size-3.5" aria-hidden />{c.phone}</a> : null}
          {c.email ? <a href={`mailto:${c.email}`} dir="ltr" className="inline-flex items-center gap-1 break-all text-link hover:underline"><Mail className="size-3.5" aria-hidden />{c.email}</a> : null}
        </div>
        {c.note ? <p className="mt-1 text-[13px] leading-6 text-muted">{c.note}</p> : null}
      </div>
      {record.canEdit ? (
        <span className="flex shrink-0 gap-1">
          {!c.archived ? <Button size="icon" variant="ghost" aria-label={`ویرایش ${c.name}`} onClick={() => { reset(); setEditing({ id: c.id, d: { name: c.name, title: c.title, phone: c.phone, email: c.email, note: c.note } }); }}><Pencil aria-hidden /></Button> : null}
          <Button size="icon" variant="ghost" aria-label={c.archived ? `بازگرداندن ${c.name}` : `بایگانی ${c.name}`} disabled={busy} onClick={() => void toggleArchive(c)}>{c.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}</Button>
        </span>
      ) : null}
    </li>
  );
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">مخاطبان</h2>
        {record.canEdit ? <Button size="sm" variant="secondary" onClick={() => { reset(); setEditing({ id: null, d: emptyContact }); }}><Plus aria-hidden /> مخاطب</Button> : null}
      </div>
      {error && !editing ? <Alert tone="danger" title={error} className="mt-3" /> : null}
      {active.length ? <ul className="mt-1 divide-y divide-border">{active.map(row)}</ul> : <p className="mt-2 text-sm text-muted">هنوز مخاطبی ثبت نشده است.</p>}
      {archived.length ? (
        <div className="mt-2 border-t border-border pt-2">
          <button type="button" className="min-h-11 text-sm font-medium text-link hover:underline" aria-expanded={showArchived} onClick={() => setShowArchived((x) => !x)}>
            {showArchived ? 'پنهان کردن بایگانی‌شده‌ها' : `مخاطبان بایگانی‌شده (${archived.length.toLocaleString('fa-IR')})`}
          </button>
          {showArchived ? <ul className="divide-y divide-border">{archived.map(row)}</ul> : null}
        </div>
      ) : null}
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'ویرایش مخاطب' : 'مخاطب تازه'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>انصراف</Button>
            <Button variant="accent" disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? <Spin /> : <Save aria-hidden />} ذخیره</Button>
          </>
        }
      >
        {editing ? (
          <div className="space-y-4">
            {error ? <Alert tone="danger" title={error} /> : null}
            <Field id="cc-name" label="نام" required error={errors.name}><Input id="cc-name" value={editing.d.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field id="cc-title" label="سمت" optional error={errors.title}><Input id="cc-title" value={editing.d.title} onChange={(e) => set({ title: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="cc-phone" label="تلفن" optional error={errors.phone}><Input id="cc-phone" dir="ltr" inputMode="tel" className="text-start" value={editing.d.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
              <Field id="cc-email" label="ایمیل" optional error={errors.email}><Input id="cc-email" dir="ltr" type="email" className="text-start" value={editing.d.email} onChange={(e) => set({ email: e.target.value })} /></Field>
            </div>
            <Field id="cc-note" label="یادداشت" optional error={errors.note}><Textarea id="cc-note" rows={2} value={editing.d.note} onChange={(e) => set({ note: e.target.value })} /></Field>
          </div>
        ) : null}
      </Dialog>
    </Card>
  );
}
