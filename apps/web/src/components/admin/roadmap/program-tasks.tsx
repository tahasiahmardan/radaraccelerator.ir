'use client';

import { PROGRAM_TASKS_MAX, TASK_PRIORITIES, TASK_PRIORITY_LABELS, type ProgramTasksView, type ProgramTaskView, type TaskPriority } from '@radar/contracts';
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, ListChecks, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));
type Draft = { key: number; id: string | null; title: string; description: string; deliverables: string; priority: TaskPriority; assigned: number };
let seq = 0;
const toDraft = (t: ProgramTaskView): Draft => ({ key: ++seq, id: t.id, title: t.title, description: t.description, deliverables: t.deliverables.join('\n'), priority: t.priority, assigned: t.assigned });
const empty = (): Draft => ({ key: ++seq, id: null, title: '', description: '', deliverables: '', priority: 'normal', assigned: 0 });
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Admin › program › predefined tasks coaches assign to companies (Admin spec §4.3 D, P-43). */
export function ProgramTasksEditor({ initial }: { initial: ProgramTasksView }) {
  const [view, setView] = useState(initial);
  const [tasks, setTasks] = useState<Draft[]>(() => initial.tasks.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const ro = !view.editable;

  const change = (next: Draft[]) => {
    setTasks(next);
    setDirty(true);
    setSaved(false);
  };
  const patch = (i: number, p: Partial<Draft>) => change(tasks.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...tasks];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    change(next);
  };

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const v = await api<ProgramTasksView>(`/admin/programs/${view.programId}/tasks`, {
        method: 'PUT',
        body: { version: view.version, tasks: tasks.map((t) => ({ id: t.id, title: t.title, description: t.description, deliverables: lines(t.deliverables), priority: t.priority })) },
      });
      setView(v);
      setTasks(v.tasks.map(toDraft));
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

  return (
    <div className="space-y-5">
      <Alert tone="info" title="کوچ‌ها این وظایف را به شرکت‌ها محول می‌کنند">
        هر کوچ هنگام ساختن وظیفه برای یک شرکت می‌تواند یکی از این وظایف را انتخاب کند و مهلت و مسئول آن را تعیین کند؛ وظیفه‌ی خودش را هم می‌تواند بسازد. حذف یک وظیفه از این فهرست، وظایفی را که قبلاً محول شده‌اند تغییر نمی‌دهد.
      </Alert>
      {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
      {saved ? <Alert tone="success" title="ذخیره شد">وظایف برنامه به‌روز شد.</Alert> : null}

      {tasks.length ? (
        <ol className="space-y-4">
          {tasks.map((t, i) => (
            <li key={t.key} aria-label={`وظیفه ${n(i + 1)}`}>
              <Card className="min-w-0 p-5 md:p-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold text-text tabular">{n(i + 1)}</span>
                    <h2 className="truncate text-lg font-semibold">{t.title || 'وظیفه‌ی تازه'}</h2>
                    {t.assigned ? <Badge tone="neutral" className="shrink-0">{n(t.assigned)} بار محول شده</Badge> : null}
                  </div>
                  {!ro ? (
                    <div className="flex shrink-0">
                      <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`جابه‌جایی وظیفه ${n(i + 1)} به بالا`}><ArrowUp className="size-4" aria-hidden /></Button>
                      <Button size="sm" variant="ghost" disabled={i === tasks.length - 1} onClick={() => move(i, 1)} aria-label={`جابه‌جایی وظیفه ${n(i + 1)} به پایین`}><ArrowDown className="size-4" aria-hidden /></Button>
                      <Button size="sm" variant="ghost" onClick={() => change(tasks.filter((_, j) => j !== i))} aria-label={`حذف وظیفه ${n(i + 1)}`}><Trash2 className="size-4" aria-hidden /></Button>
                    </div>
                  ) : null}
                </div>
                <fieldset disabled={ro} className="grid min-w-0 gap-4 lg:grid-cols-[1fr_200px]">
                  <Field id={`pt-${t.key}-title`} label="عنوان وظیفه" required error={fe(`tasks.${i}.title`)}>
                    <Input id={`pt-${t.key}-title`} value={t.title} maxLength={160} onChange={(e) => patch(i, { title: e.target.value })} />
                  </Field>
                  <Field id={`pt-${t.key}-priority`} label="اولویت پیش‌فرض">
                    <Select id={`pt-${t.key}-priority`} value={t.priority} onChange={(e) => patch(i, { priority: e.target.value as TaskPriority })}>
                      {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{TASK_PRIORITY_LABELS[p]}</option>)}
                    </Select>
                  </Field>
                  <Field id={`pt-${t.key}-desc`} label="شرح و دستورالعمل" optional className="lg:col-span-2" error={fe(`tasks.${i}.description`)}>
                    <Textarea id={`pt-${t.key}-desc`} rows={3} maxLength={3000} value={t.description} onChange={(e) => patch(i, { description: e.target.value })} />
                  </Field>
                  <Field id={`pt-${t.key}-del`} label="تحویلی‌های مورد انتظار" optional hint="هر مورد در یک خط؛ حداکثر ۱۰." className="lg:col-span-2" error={fe(`tasks.${i}.deliverables`)}>
                    <Textarea id={`pt-${t.key}-del`} rows={2} value={t.deliverables} onChange={(e) => patch(i, { deliverables: e.target.value })} />
                  </Field>
                </fieldset>
              </Card>
            </li>
          ))}
        </ol>
      ) : (
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-link"><ListChecks className="size-6" aria-hidden /></span>
          <div className="mt-4 font-semibold text-text-strong">این برنامه هنوز وظیفه‌ی از پیش تعریف‌شده ندارد</div>
          <p className="mx-auto mt-1 max-w-md text-sm leading-7 text-muted">وظایفی را که همه‌ی شرکت‌های برنامه معمولاً انجام می‌دهند اینجا تعریف کنید. بدون آن، کوچ‌ها وظایف را خودشان می‌نویسند.</p>
        </Card>
      )}

      {!ro ? (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/95 px-1 py-3 backdrop-blur">
          <Button variant="secondary" onClick={() => change([...tasks, empty()])} disabled={tasks.length >= PROGRAM_TASKS_MAX}><Plus className="size-4" aria-hidden /> وظیفه‌ی تازه</Button>
          <div className="flex items-center gap-3">
            {dirty ? <span className="text-sm text-muted">تغییرات ذخیره نشده</span> : null}
            <Button variant="accent" onClick={save} loading={busy} disabled={!dirty}><Save className="size-4" aria-hidden /> ذخیره‌ی وظایف</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
