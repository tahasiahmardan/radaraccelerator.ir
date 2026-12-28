'use client';

import {
  DEFAULT_REPORT_REMINDERS,
  REPORT_ACTIVITIES_MAX,
  REPORT_EVERY,
  REPORT_EVERY_LABELS,
  REPORT_SUBMITTERS,
  REPORT_SUBMITTER_LABELS,
  reminderOffsets,
  reportPeriods,
  type ProgramReportsView,
  type ReportActivityView,
  type ReportEvery,
  type ReportReminders,
  type ReportSchedule,
  type ReportSubmitter,
} from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Radio, Select, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, BellRing, FileBarChart, Plus, Save, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { jalaliDay } from '@/components/admin/programs/bits';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));
type Kind = ReportSchedule['kind'];
type Draft = {
  key: number;
  id: string | null;
  title: string;
  description: string;
  formVersionId: string;
  submitter: ReportSubmitter;
  kind: Kind;
  dueOn: string;
  firstDueOn: string;
  every: ReportEvery;
  endOn: string;
  reminders: ReportReminders;
  reports: number;
  formLabel: string | null;
};
let seq = 0;
const toDraft = (a: ReportActivityView): Draft => ({
  key: ++seq,
  id: a.id,
  title: a.title,
  description: a.description,
  formVersionId: a.formVersionId,
  submitter: a.submitter,
  kind: a.schedule.kind,
  dueOn: a.schedule.kind === 'once' ? a.schedule.dueOn : '',
  firstDueOn: a.schedule.kind === 'recurring' ? a.schedule.firstDueOn : '',
  every: a.schedule.kind === 'recurring' ? a.schedule.every : 'month',
  endOn: a.schedule.kind === 'recurring' ? a.schedule.endOn : '',
  reminders: a.reminders,
  reports: a.reports,
  formLabel: a.form ? `${a.form.name} · نسخه‌ی ${n(a.form.number)}` : null,
});
const empty = (formVersionId: string): Draft => ({ key: ++seq, id: null, title: '', description: '', formVersionId, submitter: 'any', kind: 'recurring', dueOn: '', firstDueOn: '', every: 'month', endOn: '', reminders: DEFAULT_REPORT_REMINDERS, reports: 0, formLabel: null });
const schedule = (d: Draft): ReportSchedule => (d.kind === 'once' ? { kind: 'once', dueOn: d.dueOn } : { kind: 'recurring', firstDueOn: d.firstDueOn, every: d.every, endOn: d.endOn });

function periodsOf(d: Draft): string[] {
  const s = schedule(d);
  if (s.kind === 'once') return s.dueOn ? [s.dueOn] : [];
  return s.firstDueOn && s.endOn && s.endOn > s.firstDueOn ? reportPeriods(s) : [];
}
function reminderText(r: ReportReminders): string {
  const o = reminderOffsets(r);
  if (!o.length) return 'بدون یادآور.';
  const when = (d: number) => (d > 0 ? `${n(d)} روز قبل از مهلت` : d === 0 ? 'روز مهلت' : `${n(-d)} روز بعد از مهلت`);
  return `یادآور ${o.map(when).join('، ')}؛ با ارسال گزارش متوقف می‌شود${r.stopOn ? ` و بعد از ${jalaliDay(r.stopOn)} دیگر فرستاده نمی‌شود` : ''}.${r.notifyCoachOverdue ? ' اگر مهلت بگذرد کوچ هم خبردار می‌شود.' : ''}`;
}

/** Admin › program › reporting activities: form, submitter, deadlines and reminders (Admin spec §4.6, P-44). */
export function ProgramReportsEditor({ initial }: { initial: ProgramReportsView }) {
  const [view, setView] = useState(initial);
  const [items, setItems] = useState<Draft[]>(() => initial.activities.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const ro = !view.editable;
  const firstForm = view.forms[0]?.latest.versionId ?? '';

  const change = (next: Draft[]) => {
    setItems(next);
    setDirty(true);
    setSaved(false);
  };
  const patch = (i: number, p: Partial<Draft>) => change(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const remind = (i: number, p: Partial<ReportReminders>) => patch(i, { reminders: { ...items[i]!.reminders, ...p } });
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    change(next);
  };

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const v = await api<ProgramReportsView>(`/admin/programs/${view.programId}/reports`, {
        method: 'PUT',
        body: {
          version: view.version,
          activities: items.map((d) => ({ id: d.id, title: d.title, description: d.description, formVersionId: d.formVersionId, submitter: d.submitter, schedule: schedule(d), reminders: d.reminders })),
        },
      });
      setView(v);
      setItems(v.activities.map(toDraft));
      setDirty(false);
      setSaved(true);
    } catch (e) {
      const err = e as ClientApiError;
      setErrors(err.fields ?? {});
      setError(err.fields && Object.keys(err.fields).length ? 'چند مورد را باید اصلاح کنید؛ کنار هر کدام نوشته شده است.' : err.message);
    } finally {
      setBusy(false);
    }
  }
  const fe = (path: string) => errors[path];
  const dateField = (id: string, label: string, value: string, set: (v: string) => void, err?: string) => (
    <div className="min-w-0 space-y-1.5">
      <label id={`${id}-label`} htmlFor={id} className="block text-sm font-medium text-text-strong">{label}</label>
      <JalaliDateField id={id} label={label} value={value} onChange={set} invalid={!!err} describedBy={err ? `${id}-error` : undefined} />
      {err ? <p id={`${id}-error`} className="text-[13px] text-danger">{err}</p> : null}
    </div>
  );

  return (
    <div className="space-y-5">
      <Alert tone="info" title="شرکت‌ها گزارش می‌دهند، کوچ‌ها بررسی می‌کنند">
        هر گزارش با یک فرم «گزارش شرکت» از کتابخانه‌ی قالب‌ها پر می‌شود. برای هر دوره، شرکت‌های پذیرفته‌شده‌ی برنامه فرم را می‌فرستند و کوچ برنامه بازخورد می‌دهد یا اصلاح می‌خواهد. حذف یک گزارش از این فهرست، گزارش‌هایی را که شرکت‌ها شروع کرده یا فرستاده‌اند پاک نمی‌کند.
      </Alert>
      {!view.forms.length ? (
        <Alert tone="warning" title="فرم «گزارش شرکت» منتشرشده‌ای نیست">
          اول در <Link href="/admin/reports/templates" className="font-medium text-link underline">کتابخانه‌ی قالب‌ها</Link> فرمی با کاربرد «گزارش شرکت» بسازید و منتشر کنید.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
      {saved ? <Alert tone="success" title="ذخیره شد">گزارش‌های برنامه به‌روز شد.</Alert> : null}

      {items.length ? (
        <ol className="space-y-4">
          {items.map((d, i) => {
            const periods = periodsOf(d);
            const known = view.forms.some((f) => f.latest.versionId === d.formVersionId);
            const p = `ra-${d.key}`;
            return (
              <li key={d.key} aria-label={`گزارش ${n(i + 1)}`}>
                <Card className="min-w-0 p-5 md:p-6">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold text-text tabular">{n(i + 1)}</span>
                      <h2 className="truncate text-lg font-semibold">{d.title || 'گزارش تازه'}</h2>
                      {d.reports ? <Badge tone="neutral" className="shrink-0">{n(d.reports)} گزارش شرکت‌ها</Badge> : null}
                    </div>
                    {!ro ? (
                      <div className="flex shrink-0">
                        <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`جابه‌جایی گزارش ${n(i + 1)} به بالا`}><ArrowUp className="size-4" aria-hidden /></Button>
                        <Button size="sm" variant="ghost" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={`جابه‌جایی گزارش ${n(i + 1)} به پایین`}><ArrowDown className="size-4" aria-hidden /></Button>
                        <Button size="sm" variant="ghost" onClick={() => change(items.filter((_, j) => j !== i))} aria-label={`حذف گزارش ${n(i + 1)}`}><Trash2 className="size-4" aria-hidden /></Button>
                      </div>
                    ) : null}
                  </div>
                  <fieldset disabled={ro} className="grid min-w-0 gap-4 lg:grid-cols-2">
                    <Field id={`${p}-title`} label="عنوان گزارش" required error={fe(`activities.${i}.title`)}>
                      <Input id={`${p}-title`} value={d.title} maxLength={120} onChange={(e) => patch(i, { title: e.target.value })} />
                    </Field>
                    <Field id={`${p}-form`} label="فرم گزارش" required error={fe(`activities.${i}.formVersionId`)} hint={d.reports ? 'گزارش‌هایی که شرکت‌ها شروع کرده‌اند با همان نسخه‌ی قبلی می‌مانند.' : undefined}>
                      <Select id={`${p}-form`} value={d.formVersionId} onChange={(e) => patch(i, { formVersionId: e.target.value })}>
                        {!d.formVersionId ? <option value="">انتخاب کنید</option> : null}
                        {!known && d.formVersionId ? <option value={d.formVersionId}>{d.formLabel ?? 'نسخه‌ی قبلی'}</option> : null}
                        {view.forms.map((f) => <option key={f.latest.versionId} value={f.latest.versionId}>{f.name} · نسخه‌ی {n(f.latest.number)}</option>)}
                      </Select>
                    </Field>
                    <Field id={`${p}-desc`} label="توضیح برای شرکت‌ها" optional className="lg:col-span-2" error={fe(`activities.${i}.description`)}>
                      <Textarea id={`${p}-desc`} rows={2} maxLength={1500} value={d.description} onChange={(e) => patch(i, { description: e.target.value })} />
                    </Field>
                    <div role="radiogroup" aria-labelledby={`${p}-who`} className="min-w-0">
                      <div id={`${p}-who`} className="text-sm font-medium text-text-strong">چه کسی می‌فرستد</div>
                      <div className="mt-1 flex flex-wrap gap-x-6">
                        {REPORT_SUBMITTERS.map((s) => <Radio key={s} name={`${p}-who`} label={REPORT_SUBMITTER_LABELS[s]} checked={d.submitter === s} onChange={() => patch(i, { submitter: s })} />)}
                      </div>
                    </div>
                    <div role="radiogroup" aria-labelledby={`${p}-kind`} className="min-w-0">
                      <div id={`${p}-kind`} className="text-sm font-medium text-text-strong">زمان‌بندی</div>
                      <div className="mt-1 flex flex-wrap gap-x-6">
                        <Radio name={`${p}-kind`} label="دوره‌ای" checked={d.kind === 'recurring'} onChange={() => patch(i, { kind: 'recurring' })} />
                        <Radio name={`${p}-kind`} label="یک‌باره" checked={d.kind === 'once'} onChange={() => patch(i, { kind: 'once' })} />
                      </div>
                    </div>
                    {d.kind === 'once' ? (
                      dateField(`${p}-due`, 'مهلت ارسال', d.dueOn, (v) => patch(i, { dueOn: v }), fe(`activities.${i}.schedule.dueOn`))
                    ) : (
                      <div className="grid min-w-0 gap-4 sm:grid-cols-[180px_1fr] lg:col-span-2 xl:grid-cols-[180px_1fr_1fr]">
                        <Field id={`${p}-every`} label="تکرار">
                          <Select id={`${p}-every`} value={d.every} onChange={(e) => patch(i, { every: e.target.value as ReportEvery })}>
                            {REPORT_EVERY.map((x) => <option key={x} value={x}>{REPORT_EVERY_LABELS[x]}</option>)}
                          </Select>
                        </Field>
                        {dateField(`${p}-first`, 'اولین مهلت', d.firstDueOn, (v) => patch(i, { firstDueOn: v }), fe(`activities.${i}.schedule.firstDueOn`))}
                        {dateField(`${p}-end`, 'پایان دوره‌ها', d.endOn, (v) => patch(i, { endOn: v }), fe(`activities.${i}.schedule.endOn`))}
                      </div>
                    )}
                    <p className="text-sm text-muted lg:col-span-2">
                      {periods.length
                        ? periods.length === 1
                          ? `یک دوره، مهلت ${jalaliDay(periods[0]!)}.`
                          : `${n(periods.length)} دوره، از ${jalaliDay(periods[0]!)} تا ${jalaliDay(periods[periods.length - 1]!)}. هر دوره بعد از گذشتن مهلت دوره‌ی قبل باز می‌شود.`
                        : 'تاریخ‌ها را وارد کنید تا دوره‌ها محاسبه شود.'}
                    </p>

                    <fieldset className="min-w-0 rounded-card border border-border p-4 lg:col-span-2">
                      <legend className="flex items-center gap-2 px-1 text-[15px] font-semibold text-text-strong"><BellRing className="size-4 text-muted" aria-hidden /> یادآورها</legend>
                      <Checkbox label="برای این گزارش یادآور فرستاده شود" checked={d.reminders.enabled} onChange={(e) => remind(i, { enabled: e.target.checked })} />
                      {d.reminders.enabled ? (
                        <div className="mt-2 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                          <Field id={`${p}-before`} label="اولین یادآور (روز قبل از مهلت)" error={fe(`activities.${i}.reminders.daysBefore`)}>
                            <Input id={`${p}-before`} type="number" inputMode="numeric" min={0} max={30} value={d.reminders.daysBefore} onChange={(e) => remind(i, { daysBefore: Number(e.target.value) })} />
                          </Field>
                          <div className="flex items-end"><Checkbox label="تکرار شود" checked={d.reminders.repeat} onChange={(e) => remind(i, { repeat: e.target.checked, count: e.target.checked ? Math.max(d.reminders.count, 2) : 1 })} /></div>
                          {d.reminders.repeat ? (
                            <>
                              <Field id={`${p}-interval`} label="فاصله‌ی یادآورها (روز)" error={fe(`activities.${i}.reminders.intervalDays`)}>
                                <Input id={`${p}-interval`} type="number" inputMode="numeric" min={1} max={30} value={d.reminders.intervalDays} onChange={(e) => remind(i, { intervalDays: Number(e.target.value) })} />
                              </Field>
                              <Field id={`${p}-count`} label="تعداد کل یادآورها" error={fe(`activities.${i}.reminders.count`)}>
                                <Input id={`${p}-count`} type="number" inputMode="numeric" min={1} max={10} value={d.reminders.count} onChange={(e) => remind(i, { count: Number(e.target.value) })} />
                              </Field>
                            </>
                          ) : null}
                          <div className="sm:col-span-2"><Checkbox label="اگر مهلت بگذرد، کوچ برنامه هم خبردار شود" checked={d.reminders.notifyCoachOverdue} onChange={(e) => remind(i, { notifyCoachOverdue: e.target.checked })} /></div>
                          <div className="sm:col-span-2">{dateField(`${p}-stop`, 'توقف یادآورها بعد از (اختیاری)', d.reminders.stopOn ?? '', (v) => remind(i, { stopOn: v || null }))}</div>
                        </div>
                      ) : null}
                      <p className="mt-3 text-sm leading-7 text-muted">{reminderText(d.reminders)} ارسال یادآورها با ماژول اعلان‌ها (پیامک و ایمیل) فعال می‌شود.</p>
                    </fieldset>
                  </fieldset>
                </Card>
              </li>
            );
          })}
        </ol>
      ) : (
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-link"><FileBarChart className="size-6" aria-hidden /></span>
          <div className="mt-4 font-semibold text-text-strong">این برنامه هنوز گزارش دوره‌ای ندارد</div>
          <p className="mx-auto mt-1 max-w-md text-sm leading-7 text-muted">گزارش پیشرفت ماهانه یا گزارش‌های یک‌باره‌ی برنامه را این‌جا با مهلت و یادآور تعریف کنید.</p>
        </Card>
      )}

      {!ro ? (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/95 px-1 py-3 backdrop-blur">
          <Button variant="secondary" onClick={() => change([...items, empty(firstForm)])} disabled={items.length >= REPORT_ACTIVITIES_MAX || !view.forms.length}><Plus className="size-4" aria-hidden /> گزارش تازه</Button>
          <div className="flex items-center gap-3">
            {dirty ? <span className="text-sm text-muted">تغییرات ذخیره نشده</span> : null}
            <Button variant="accent" onClick={save} loading={busy} disabled={!dirty}><Save className="size-4" aria-hidden /> ذخیره‌ی گزارش‌ها</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
