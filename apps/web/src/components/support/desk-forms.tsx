'use client';

import {
  CANNED_LIMITS,
  SUPPORT_HOLIDAYS_MAX,
  SUPPORT_HOURS_TEMPLATE,
  SUPPORT_LIMITS,
  SUPPORT_WEEKDAYS,
  type AdminTicketCategoryView,
  type CannedResponsesView,
  type CannedResponseView,
  type SupportHours,
  type SupportHoursView,
  type TicketCategoriesView,
} from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, cn, Dialog, Field, Input, Select, StatePanel, Switch, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, CalendarOff, MessageSquareText, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));

function useSave<T>() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  async function save(method: 'POST' | 'PUT', path: string, body: unknown, done?: (r: T) => void) {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await api<T>(path, { method, body });
      done?.(r);
      router.refresh();
      return true;
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.message);
      setFields(x.fields ?? {});
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, save, setError };
}

// ─── Canned responses ────────────────────────────────────────────────────────

export function CannedResponses({ v }: { v: CannedResponsesView }) {
  const [editing, setEditing] = useState<CannedResponseView | 'new' | null>(null);
  const active = v.items.filter((c) => c.active).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{v.items.length ? `${n(active)} پاسخ فعال از ${n(v.items.length)}` : 'هنوز پاسخ آماده‌ای ساخته نشده است.'}</p>
        {v.canManage ? <Button variant="accent" onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden /> پاسخ آماده‌ی تازه</Button> : null}
      </div>
      {!v.canManage ? <Alert tone="info" title="فقط مشاهده">برای ساختن و ویرایش پاسخ‌های آماده مجوز «مدیریت پشتیبانی» لازم است.</Alert> : null}
      {v.items.length ? (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label="پاسخ‌های آماده">
          {v.items.map((c) => (
            <li key={c.id}>
              <Card className={cn('flex h-full flex-col gap-3 p-5', !c.active && 'opacity-70')}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-base font-semibold text-text-strong">{c.title}</h2>
                  <div className="flex shrink-0 items-center gap-2">
                    {!c.active ? <Badge tone="neutral">غیرفعال</Badge> : null}
                    <Badge tone={c.categoryName ? 'primary' : 'neutral'}>{c.categoryName ?? 'همه‌ی دسته‌ها'}</Badge>
                  </div>
                </div>
                <p className="line-clamp-4 whitespace-pre-line text-[14.5px] leading-7 text-text">{c.body}</p>
                <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3 text-[13px] text-muted">
                  <span>{c.updatedByName} · {formatJalaliDate(new Date(c.updatedAt), { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  {v.canManage ? (
                    <Button variant="ghost" size="sm" onClick={() => setEditing(c)} aria-label={`ویرایش «${c.title}»`}><Pencil className="size-4" aria-hidden /> ویرایش</Button>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card className="p-0">
          <StatePanel className="py-14" icon={<MessageSquareText aria-hidden />} title="پاسخ آماده‌ای نیست" description="برای پرسش‌های تکراری متن آماده بسازید؛ کارشناس آن را در پاسخ تیکت درج و پیش از ارسال ویرایش می‌کند." />
        </Card>
      )}
      {editing ? <CannedDialog key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} categories={v.categories} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function CannedDialog({ item, categories, onClose }: { item: CannedResponseView | null; categories: CannedResponsesView['categories']; onClose: () => void }) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [body, setBody] = useState(item?.body ?? '');
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? '');
  const [active, setActive] = useState(item?.active ?? true);
  const { busy, error, fields, save } = useSave();
  async function submit() {
    const ok = await save(item ? 'PUT' : 'POST', item ? `/admin/support/responses/${item.id}` : '/admin/support/responses', { title, body, categoryId, active, version: item?.version ?? null });
    if (ok) onClose();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={item ? 'ویرایش پاسخ آماده' : 'پاسخ آماده‌ی تازه'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>انصراف</Button>
          <Button variant="accent" onClick={submit} loading={busy} disabled={title.trim().length < CANNED_LIMITS.titleMin || body.trim().length < CANNED_LIMITS.bodyMin}><Save className="size-4" aria-hidden /> ذخیره</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
        <Field id="cr-title" label="عنوان" required error={fields.title} hint="فقط کارشناس‌ها عنوان را می‌بینند.">
          <Input id="cr-title" value={title} maxLength={CANNED_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id="cr-body" label="متن پاسخ" required error={fields.body} hint="کارشناس پیش از ارسال می‌تواند متن را تغییر دهد.">
          <Textarea id="cr-body" rows={7} value={body} maxLength={CANNED_LIMITS.bodyMax} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Field id="cr-category" label="دسته" error={fields.categoryId} hint="در تیکت‌های این دسته اول پیشنهاد می‌شود.">
          <Select id="cr-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">همه‌ی دسته‌ها</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Switch label="فعال (در پاسخ تیکت‌ها پیشنهاد شود)" checked={active} onChange={(e) => setActive(e.target.checked)} />
      </div>
    </Dialog>
  );
}

// ─── Categories ──────────────────────────────────────────────────────────────

export function TicketCategories({ v }: { v: TicketCategoriesView }) {
  const [editing, setEditing] = useState<AdminTicketCategoryView | 'new' | null>(null);
  const move = useSave();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">شرکت‌ها هنگام ثبت تیکت یکی از دسته‌های فعال را انتخاب می‌کنند، به همین ترتیب. دسته حذف نمی‌شود؛ غیرفعال کردن آن را از فرم شرکت برمی‌دارد و تیکت‌های قبلی دسته‌ی خود را نگه می‌دارند.</p>
        {v.canManage ? <Button variant="accent" onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden /> دسته‌ی تازه</Button> : null}
      </div>
      {move.error ? <Alert tone="danger" title="جابه‌جا نشد">{move.error}</Alert> : null}
      <Card className="overflow-hidden p-0">
        <ol className="divide-y divide-border" aria-label="دسته‌های تیکت">
          {v.items.map((c, i) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap">
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-sm tabular text-muted">{n(i + 1)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-text-strong">{c.name}</span>
                  {!c.active ? <Badge tone="neutral">غیرفعال</Badge> : null}
                  {c.builtIn ? <Badge tone="neutral">پیش‌فرض</Badge> : null}
                </div>
                {c.description ? <p className="mt-0.5 text-[13.5px] text-muted">{c.description}</p> : null}
              </div>
              <div className="ms-auto flex shrink-0 items-center gap-1 text-[13px] text-muted">
                <span className="me-2 whitespace-nowrap">{n(c.tickets)} تیکت{c.openTickets ? ` · ${n(c.openTickets)} جاری` : ''}</span>
                {v.canManage ? (
                  <>
                    <Button variant="ghost" size="sm" aria-label={`بالا بردن «${c.name}»`} disabled={i === 0 || move.busy} onClick={() => move.save('POST', `/admin/support/categories/${c.id}/move`, { direction: 'up' })}><ArrowUp className="size-4" aria-hidden /></Button>
                    <Button variant="ghost" size="sm" aria-label={`پایین بردن «${c.name}»`} disabled={i === v.items.length - 1 || move.busy} onClick={() => move.save('POST', `/admin/support/categories/${c.id}/move`, { direction: 'down' })}><ArrowDown className="size-4" aria-hidden /></Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditing(c)} aria-label={`ویرایش «${c.name}»`}><Pencil className="size-4" aria-hidden /></Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </Card>
      {editing ? <CategoryDialog key={editing === 'new' ? 'new' : editing.id} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function CategoryDialog({ item, onClose }: { item: AdminTicketCategoryView | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [active, setActive] = useState(item?.active ?? true);
  const { busy, error, fields, save } = useSave();
  async function submit() {
    if (await save(item ? 'PUT' : 'POST', item ? `/admin/support/categories/${item.id}` : '/admin/support/categories', { name, description, active })) onClose();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={item ? 'ویرایش دسته' : 'دسته‌ی تازه'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>انصراف</Button>
          <Button variant="accent" onClick={submit} loading={busy} disabled={name.trim().length < 2}><Save className="size-4" aria-hidden /> ذخیره</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
        <Field id="cat-name" label="نام دسته" required error={fields.name}>
          <Input id="cat-name" value={name} maxLength={SUPPORT_LIMITS.categoryNameMax} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="cat-desc" label="توضیح برای شرکت‌ها" optional error={fields.description} hint="زیر نام دسته در فرم ثبت تیکت نمایش داده می‌شود.">
          <Textarea id="cat-desc" rows={3} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Switch label="فعال (در فرم ثبت تیکت نمایش داده شود)" checked={active} onChange={(e) => setActive(e.target.checked)} />
        {item && item.openTickets && !active ? <p className="text-sm text-muted">{n(item.openTickets)} تیکت جاری در این دسته می‌ماند و مثل قبل پیگیری می‌شود.</p> : null}
      </div>
    </Dialog>
  );
}

// ─── Working hours ───────────────────────────────────────────────────────────

export function HoursForm({ v }: { v: SupportHoursView }) {
  const [h, setH] = useState<SupportHours>(v.hours ?? SUPPORT_HOURS_TEMPLATE);
  const [newDate, setNewDate] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [saved, setSaved] = useState(false);
  const { busy, error, fields, save, setError } = useSave<SupportHoursView>();
  const ro = !v.canManage;
  const setDay = (key: keyof SupportHours['days'], patch: Partial<SupportHours['days'][keyof SupportHours['days']]>) => setH({ ...h, days: { ...h.days, [key]: { ...h.days[key], ...patch } } });
  function addHoliday() {
    if (!newDate) return setError('تاریخ تعطیلی را انتخاب کنید.');
    if (h.holidays.some((x) => x.date === newDate)) return setError('این روز قبلاً اضافه شده است.');
    setError(null);
    setH({ ...h, holidays: [...h.holidays, { date: newDate, label: newLabel.trim() }].sort((a, b) => a.date.localeCompare(b.date)) });
    setNewDate('');
    setNewLabel('');
  }
  async function submit() {
    setSaved(false);
    if (await save('PUT', '/admin/support/hours', { ...h, version: v.version })) setSaved(true);
  }
  const fieldError = Object.entries(fields).find(([k]) => k.startsWith('days'))?.[1];
  return (
    <div className="space-y-6">
      {!v.hours ? <Alert tone="warning" title="ساعات کاری هنوز تنظیم نشده است">تا ذخیره نکنید، به شرکت‌ها وضعیت پاسخ‌گویی نشان داده نمی‌شود. برنامه‌ی زیر فقط پیشنهاد است.</Alert> : null}
      {saved ? <Alert tone="success" title="ذخیره شد">شرکت‌ها از همین حالا وضعیت تازه را می‌بینند.</Alert> : null}
      {error ? <Alert tone="danger" title="ذخیره نشد">{fieldError ?? error}</Alert> : null}
      {ro ? <Alert tone="info" title="فقط مشاهده">برای تغییر ساعات کاری مجوز «مدیریت پشتیبانی» لازم است.</Alert> : null}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-lg font-semibold">برنامه‌ی هفتگی</h2>
          <p className="text-sm text-muted">به وقت تهران. ثبت تیکت همیشه باز است؛ تیکتی که بیرون از این ساعت‌ها ثبت شود در نوبت کاری بعدی بررسی می‌شود.</p>
        </div>
        <ul className="divide-y divide-border">
          {SUPPORT_WEEKDAYS.map((d) => {
            const day = h.days[d.key];
            return (
              <li key={d.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <div className="w-28 shrink-0">
                  <Checkbox label={d.label} checked={day.open} disabled={ro} onChange={(e) => setDay(d.key, { open: e.target.checked })} />
                </div>
                {day.open ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-sm text-muted">
                      از
                      <Input type="time" dir="ltr" className="w-32" value={day.from} disabled={ro} aria-label={`شروع ${d.label}`} onChange={(e) => setDay(d.key, { from: e.target.value })} />
                    </label>
                    <label className="flex items-center gap-2 text-sm text-muted">
                      تا
                      <Input type="time" dir="ltr" className="w-32" value={day.to} disabled={ro} aria-label={`پایان ${d.label}`} onChange={(e) => setDay(d.key, { to: e.target.value })} />
                    </label>
                  </div>
                ) : (
                  <span className="text-sm text-muted">تعطیل</span>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">روزهای تعطیل</h2>
          <p className="text-sm text-muted">تعطیلات رسمی یا روزهایی که پشتیبانی پاسخ نمی‌دهد (حداکثر {n(SUPPORT_HOLIDAYS_MAX)} روز).</p>
        </div>
        {h.holidays.length ? (
          <ul className="divide-y divide-border rounded-[12px] border border-border">
            {h.holidays.map((x) => (
              <li key={x.date} className="flex items-center gap-3 px-4 py-2.5 text-[14.5px]">
                <CalendarOff className="size-4 shrink-0 text-muted" aria-hidden />
                <span className="font-medium text-text-strong">{formatJalaliDate(new Date(`${x.date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                {x.label ? <span className="truncate text-muted">{x.label}</span> : null}
                {!ro ? (
                  <Button variant="ghost" size="sm" className="ms-auto" aria-label="برداشتن روز تعطیل" onClick={() => setH({ ...h, holidays: h.holidays.filter((y) => y.date !== x.date) })}><Trash2 className="size-4" aria-hidden /></Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">روز تعطیلی ثبت نشده است.</p>
        )}
        {!ro && h.holidays.length < SUPPORT_HOLIDAYS_MAX ? (
          <div className="flex flex-wrap items-end gap-3 rounded-[12px] border border-border bg-surface-2/50 p-3">
            <Field id="hol-date" label="تاریخ" className="min-w-[260px] flex-1">
              <JalaliDateField id="hol-date" label="تاریخ" value={newDate} onChange={setNewDate} />
            </Field>
            <Field id="hol-label" label="عنوان" optional className="min-w-[200px] flex-1">
              <Input id="hol-label" value={newLabel} maxLength={60} onChange={(e) => setNewLabel(e.target.value)} />
            </Field>
            <Button variant="secondary" className="mb-0.5" onClick={addHoliday}><Plus className="size-4" aria-hidden /> افزودن</Button>
          </div>
        ) : null}
      </Card>
      <Card className="space-y-4 p-5">
        <Field id="hours-notice" label="پیام برای شرکت‌ها" optional hint="زیر وضعیت پاسخ‌گویی در بخش پشتیبانی شرکت نمایش داده می‌شود.">
          <Textarea id="hours-notice" rows={3} value={h.notice} disabled={ro} maxLength={300} onChange={(e) => setH({ ...h, notice: e.target.value })} />
        </Field>
      </Card>
      {!ro ? (
        <div className="flex justify-end">
          <Button variant="accent" onClick={submit} loading={busy}><Save className="size-4" aria-hidden /> ذخیره‌ی ساعات کاری</Button>
        </div>
      ) : null}
      <p className="text-[13px] text-muted">{v.updatedByName && v.updatedAt ? `آخرین تغییر: ${v.updatedByName} · ${formatJalaliDate(new Date(v.updatedAt), { day: 'numeric', month: 'long', year: 'numeric' })}` : null}</p>
    </div>
  );
}

/** Canned-response picker of the staff reply box: fills the message, which the agent edits before sending. */
export function CannedPicker({ items, onPick }: { items: { id: string; title: string; body: string }[]; onPick: (body: string) => void }) {
  if (!items.length) return null;
  return (
    <Select
      aria-label="درج پاسخ آماده"
      className="w-full sm:w-72"
      value=""
      onChange={(e) => {
        const c = items.find((x) => x.id === e.target.value);
        if (c) onPick(c.body);
      }}
    >
      <option value="">درج پاسخ آماده…</option>
      {items.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
    </Select>
  );
}

