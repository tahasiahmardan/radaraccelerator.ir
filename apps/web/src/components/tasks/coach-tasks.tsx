'use client';

import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_SOURCE_LABELS, type FileMeta, type PersonRef, type ProgramTaskView, type StaffTaskDetail, type StaffTasksView, type TaskPriority, type TaskSubmissionView } from '@radar/contracts';
import { Alert, Button, Card, Dialog as Dialog2, Field, Input, Select, StatTile, Textarea } from '@radar/ui';
import { Check, CircleCheck, Pencil, Plus, Undo2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { AttachmentPicker, coachTaskHref, DueText, dayTime, n, PriorityText, SubmissionHistory, TaskBrief, TaskList, TaskStatusBadge } from './bits';

const firstError = (e: ClientApiError) => Object.values(e.fields ?? {})[0] ?? e.message;

type FormValue = { programTaskId: string; title: string; description: string; deliverables: string; priority: TaskPriority; dueOn: string; assigneeId: string; files: FileMeta[]; reason: string };
const blank: FormValue = { programTaskId: '', title: '', description: '', deliverables: '', priority: 'normal', dueOn: '', assigneeId: '', files: [], reason: '' };

/** Create or edit a task for one company (Coach spec §3.4 C). */
function TaskFormDialog({ open, onClose, companyId, members, programTasks, task, onDone }: { open: boolean; onClose: () => void; companyId: string; members: PersonRef[]; programTasks: ProgramTaskView[]; task?: StaffTaskDetail; onDone: (t: StaffTaskDetail) => void }) {
  const initial: FormValue = task
    ? { programTaskId: '', title: task.title, description: task.description, deliverables: task.deliverables.join('\n'), priority: task.priority, dueOn: task.dueOn ?? '', assigneeId: task.assignee?.id ?? '', files: task.resources, reason: '' }
    : blank;
  const [v, setV] = useState<FormValue>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const id = useId();
  const set = (p: Partial<FormValue>) => setV((x) => ({ ...x, ...p }));
  const dueChanged = !!task?.dueOn && v.dueOn !== task.dueOn;
  const pick = (ptId: string) => {
    const pt = programTasks.find((x) => x.id === ptId);
    set(pt ? { programTaskId: pt.id, title: pt.title, description: pt.description, deliverables: pt.deliverables.join('\n'), priority: pt.priority } : { programTaskId: '' });
  };
  async function save() {
    setBusy(true);
    setError(null);
    setFields({});
    const body = { title: v.title, description: v.description, deliverables: v.deliverables.split('\n'), priority: v.priority, dueOn: v.dueOn, assigneeId: v.assigneeId, fileIds: v.files.map((f) => f.id) };
    try {
      const t = task
        ? await api<StaffTaskDetail>(coachTaskApi(companyId, task.id), { method: 'PUT', body: { ...body, reason: v.reason, version: task.updatedAt, previousDueOn: task.dueOn ?? '' } })
        : await api<StaffTaskDetail>(`/coach/monitoring/${companyId}/tasks`, { method: 'POST', body: { ...body, programTaskId: v.programTaskId } });
      if (!task) setV(blank);
      onDone(t);
      onClose();
    } catch (e) {
      const err = e as ClientApiError;
      setFields(err.fields ?? {});
      setError(firstError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog2 open={open} onClose={onClose} title={task ? 'ویرایش وظیفه' : 'وظیفه‌ی تازه'} footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>انصراف</Button><Button variant="accent" onClick={save} loading={busy} disabled={v.title.trim().length < 3 || v.description.trim().length < 10 || (dueChanged && v.reason.trim().length < 5)}>{task ? 'ذخیره' : 'محول کردن وظیفه'}</Button></>}>
      <div className="space-y-4">
        {error ? <Alert tone="danger" title="ثبت نشد">{error}</Alert> : null}
        {!task && programTasks.length ? (
          <Field id={`${id}-pt`} label="از وظایف برنامه" optional hint="انتخاب یک وظیفه‌ی برنامه شرح آن را پر می‌کند؛ می‌توانید آن را برای این شرکت تغییر دهید.">
            <Select id={`${id}-pt`} value={v.programTaskId} onChange={(e) => pick(e.target.value)}>
              <option value="">وظیفه‌ی خودم (بدون الگو)</option>
              {programTasks.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </Select>
          </Field>
        ) : null}
        <Field id={`${id}-title`} label="عنوان" required error={fields.title}>
          <Input id={`${id}-title`} value={v.title} maxLength={160} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field id={`${id}-desc`} label="شرح، هدف و دستورالعمل" required error={fields.description} hint="شرکت دقیقاً همین را می‌خواند.">
          <Textarea id={`${id}-desc`} rows={4} maxLength={4000} value={v.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <Field id={`${id}-del`} label="تحویلی‌های مورد انتظار" optional hint="هر مورد در یک خط." error={fields.deliverables}>
          <Textarea id={`${id}-del`} rows={2} value={v.deliverables} onChange={(e) => set({ deliverables: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-who`} label="مسئول" error={fields.assigneeId}>
            <Select id={`${id}-who`} value={v.assigneeId} onChange={(e) => set({ assigneeId: e.target.value })}>
              <option value="">کل شرکت</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
            </Select>
          </Field>
          <Field id={`${id}-pri`} label="اولویت">
            <Select id={`${id}-pri`} value={v.priority} onChange={(e) => set({ priority: e.target.value as TaskPriority })}>
              {TASK_PRIORITIES.map((p) => <option key={p} value={p}>{TASK_PRIORITY_LABELS[p]}</option>)}
            </Select>
          </Field>
        </div>
        <div className="space-y-1.5">
          <label id={`${id}-due-label`} htmlFor={`${id}-due`} className="block text-sm font-medium text-text-strong">مهلت <span className="font-normal text-muted">(اختیاری)</span></label>
          <JalaliDateField id={`${id}-due`} label="مهلت" value={v.dueOn} onChange={(x) => set({ dueOn: x })} />
        </div>
        <AttachmentPicker id={`${id}-files`} files={v.files} setFiles={(files) => set({ files })} uploadUrl={`/coach/monitoring/${companyId}/tasks/files`} fileHref={(fid) => (task && task.resources.some((r) => r.id === fid) ? `/api${coachTaskApi(companyId, task.id)}/files/${fid}` : null)} label="فایل‌ها و منابع" />
        {task ? (
          <Field id={`${id}-reason`} label="دلیل تغییر" optional={!dueChanged} required={dueChanged} error={fields.reason} hint={dueChanged ? 'تغییر مهلت بدون دلیل ثبت نمی‌شود.' : 'در سابقه‌ی وظیفه ثبت می‌شود؛ شرکت آن را نمی‌بیند.'}>
            <Textarea id={`${id}-reason`} rows={2} maxLength={500} value={v.reason} onChange={(e) => set({ reason: e.target.value })} />
          </Field>
        ) : null}
      </div>
    </Dialog2>
  );
}

const coachTaskApi = (companyId: string, id: string) => `/coach/monitoring/${companyId}/tasks/${id}`;

/** Coach › one company › tasks (Coach spec §3.4 C). */
export function CoachTasksBoard({ initial }: { initial: StaffTasksView }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const c = initial.counts;
  return (
    <div className="space-y-6">
      {initial.graduated ? <Alert tone="info" title="فقط‌خواندنی">این شرکت فارغ‌التحصیل شده است؛ وظایفش به‌عنوان سابقه نگه داشته می‌شود.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="منتظر بررسی شما" value={n(c.submitted)} hint={c.submitted ? 'تحویل‌های تازه را بررسی کنید' : 'تحویلی در انتظار نیست'} />
        <StatTile label="منتظر شرکت" value={n(c.open + c.revision)} hint={c.revision ? `${n(c.revision)} مورد در حال اصلاح` : 'وظایف باز'} />
        <StatTile label="عقب‌افتاده" value={n(c.overdue)} hint={c.overdue ? 'مهلت گذشته و کار نرسیده' : 'هیچ موردی عقب نیست'} />
        <StatTile label="انجام‌شده" value={n(c.done)} hint={`از ${n(initial.tasks.length - c.cancelled)} وظیفه‌ی فعال`} />
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold">وظایف شرکت</h2>
            <p className="text-sm text-muted">وظایف برنامه و وظایفی که خودتان می‌سازید؛ با مهلت، اولویت و مسئول.</p>
          </div>
          {initial.editable ? <Button variant="accent" onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden /> وظیفه‌ی تازه</Button> : null}
        </div>
        <div className="border-t border-border">
          <TaskList tasks={initial.tasks} href={(id) => coachTaskHref(initial.companyId, id)} staff empty={{ title: 'هنوز وظیفه‌ای محول نشده است', text: initial.editable ? 'با «وظیفه‌ی تازه» یکی از وظایف برنامه یا وظیفه‌ی خودتان را به این شرکت محول کنید.' : 'برای این شرکت وظیفه‌ای ثبت نشده است.' }} />
        </div>
      </Card>
      {initial.editable ? (
        <TaskFormDialog open={adding} onClose={() => setAdding(false)} companyId={initial.companyId} members={initial.members} programTasks={initial.programTasks} onDone={(t) => router.push(coachTaskHref(initial.companyId, t.id))} />
      ) : null}
    </div>
  );
}

function ReviewForm({ companyId, taskId, s, onDone }: { companyId: string; taskId: string; s: TaskSubmissionView; onDone: (t: StaffTaskDetail) => void }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState<null | 'accepted' | 'revision'>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  async function send(verdict: 'accepted' | 'revision') {
    setBusy(verdict);
    setError(null);
    try {
      onDone(await api<StaffTaskDetail>(`${coachTaskApi(companyId, taskId)}/review`, { method: 'POST', body: { submissionId: s.id, verdict, feedback } }));
      setFeedback('');
    } catch (e) {
      setError(firstError(e as ClientApiError));
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="mt-4 space-y-3 rounded-[12px] border border-primary/40 bg-primary-soft/40 p-4">
      <div className="font-semibold text-text-strong">بررسی این ارسال</div>
      {error ? <Alert tone="danger" title="ثبت نشد">{error}</Alert> : null}
      <Field id={id} label="بازخورد برای شرکت" hint="برای درخواست اصلاح لازم است؛ بنویسید دقیقاً چه چیزی تغییر کند.">
        <Textarea id={id} rows={3} maxLength={3000} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => send('revision')} loading={busy === 'revision'} disabled={!!busy || feedback.trim().length < 10}><Undo2 className="size-4" aria-hidden /> درخواست اصلاح</Button>
        <Button variant="accent" onClick={() => send('accepted')} loading={busy === 'accepted'} disabled={!!busy}><Check className="size-4" aria-hidden /> پذیرش و پایان وظیفه</Button>
      </div>
    </div>
  );
}

function CloseDialog({ open, onClose, task, to, onDone }: { open: boolean; onClose: () => void; task: StaffTaskDetail; to: 'complete' | 'cancel'; onDone: (t: StaffTaskDetail) => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  async function send() {
    setBusy(true);
    setError(null);
    try {
      onDone(await api<StaffTaskDetail>(`${coachTaskApi(task.companyId, task.id)}/${to}`, { method: 'POST', body: { reason } }));
      onClose();
    } catch (e) {
      setError(firstError(e as ClientApiError));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog2 open={open} onClose={onClose} title={to === 'complete' ? `«${task.title}» انجام‌شده علامت بخورد؟` : `لغو «${task.title}»؟`} footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>انصراف</Button><Button variant={to === 'cancel' ? 'destructive' : 'accent'} onClick={send} loading={busy} disabled={reason.trim().length < 5}>{to === 'complete' ? 'انجام شد' : 'لغو وظیفه'}</Button></>}>
      <div className="space-y-3">
        {error ? <Alert tone="danger" title="ثبت نشد">{error}</Alert> : null}
        <p className="text-[15px] leading-7 text-muted">{to === 'complete' ? 'وقتی کار بیرون از سامانه انجام شده یا ارسال تازه‌ای لازم نیست.' : 'وظیفه با سابقه‌اش می‌ماند و شرکت دلیل لغو را می‌بیند.'}</p>
        <Field id={id} label="توضیح برای شرکت" required>
          <Textarea id={id} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Dialog2>
  );
}

/** Coach › one task: brief, submissions with the review form, facts, actions and history. */
export function CoachTaskPanel({ initial, programTasks }: { initial: StaffTaskDetail; programTasks: ProgramTaskView[] }) {
  const [t, setT] = useState(initial);
  const [dialog, setDialog] = useState<null | 'edit' | 'complete' | 'cancel'>(null);
  const router = useRouter();
  const update = (next: StaffTaskDetail) => {
    setT(next);
    router.refresh();
  };
  const open = t.status !== 'done' && t.status !== 'cancelled';
  const fileHref = (fid: string) => `/api${coachTaskApi(t.companyId, t.id)}/files/${fid}`;
  const pending = t.status === 'submitted' ? t.submissionsList[0] : undefined;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        {t.status === 'done' && t.closedNote ? <Alert tone="success" title="انجام‌شده علامت خورد">{t.closedNote}</Alert> : null}
        {t.status === 'cancelled' ? <Alert tone="info" title="این وظیفه لغو شد">{t.closedNote}</Alert> : null}
        <Card className="min-w-0 p-5 md:p-6">
          <h2 className="mb-3 text-lg font-semibold">شرح وظیفه</h2>
          <TaskBrief description={t.description} deliverables={t.deliverables} resources={t.resources} fileHref={fileHref} />
        </Card>
        <Card className="min-w-0 overflow-hidden p-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">تحویل‌ها و بازخوردها</h2>
            <p className="text-sm text-muted">{t.submissionsList.length ? `${n(t.submissionsList.length)} ارسال؛ جدیدترین بالا.` : 'شرکت هنوز کاری نفرستاده است.'}</p>
          </div>
          <SubmissionHistory list={t.submissionsList} fileHref={fileHref}>
            {(s) => (t.editable && pending?.id === s.id ? <ReviewForm companyId={t.companyId} taskId={t.id} s={s} onDone={update} /> : null)}
          </SubmissionHistory>
        </Card>
      </div>
      <div className="min-w-0 space-y-6">
        <Card className="p-5">
          <dl className="space-y-3 text-[14.5px]">
            <Fact label="وضعیت"><TaskStatusBadge status={t.status} staff /></Fact>
            <Fact label="مهلت"><DueText dueOn={t.dueOn} overdue={t.overdue} /></Fact>
            <Fact label="اولویت"><PriorityText p={t.priority} /></Fact>
            <Fact label="مسئول">{t.assignee ? t.assignee.fullName : 'کل شرکت'}</Fact>
            <Fact label="نوع">{TASK_SOURCE_LABELS[t.source]}</Fact>
            <Fact label="محول شده">{[t.createdBy?.fullName, dayTime(t.createdAt)].filter(Boolean).join(' · ')}</Fact>
            {t.completedAt ? <Fact label="پایان">{dayTime(t.completedAt)}</Fact> : null}
          </dl>
          {t.editable && open ? (
            <div className="mt-5 grid gap-2">
              <Button variant="secondary" onClick={() => setDialog('edit')}><Pencil className="size-4" aria-hidden /> ویرایش وظیفه</Button>
              {t.status !== 'submitted' ? <Button variant="secondary" onClick={() => setDialog('complete')}><CircleCheck className="size-4" aria-hidden /> انجام‌شده علامت بزن</Button> : null}
              <Button variant="ghost" onClick={() => setDialog('cancel')}><X className="size-4" aria-hidden /> لغو وظیفه</Button>
            </div>
          ) : null}
        </Card>
        <Card className="min-w-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">سابقه</h2>
            <p className="mt-0.5 text-sm text-muted">داخلی؛ دلیل تغییرات را شرکت نمی‌بیند.</p>
          </div>
          <ol className="max-h-[520px] divide-y divide-border overflow-y-auto">
            {t.changes.map((c) => (
              <li key={c.id} className="px-5 py-3">
                <div className="text-[14.5px] leading-7 text-text-strong">{c.summary}</div>
                {c.reason ? <div className="text-[13.5px] leading-6 text-text">دلیل: {c.reason}</div> : null}
                <div className="text-[12.5px] text-muted">{[c.by?.fullName, dayTime(c.at)].filter(Boolean).join(' · ')}</div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      {t.editable && open ? (
        <>
          <TaskFormDialog key={t.updatedAt} open={dialog === 'edit'} onClose={() => setDialog(null)} companyId={t.companyId} members={t.members} programTasks={programTasks} task={t} onDone={update} />
          <CloseDialog open={dialog === 'complete'} onClose={() => setDialog(null)} task={t} to="complete" onDone={update} />
          <CloseDialog open={dialog === 'cancel'} onClose={() => setDialog(null)} task={t} to="cancel" onDone={update} />
        </>
      ) : null}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-left text-text-strong">{children}</dd>
    </div>
  );
}

