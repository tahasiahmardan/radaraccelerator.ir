'use client';

import { ROADMAP_PHASE_STATE_LABELS, type CompanyRoadmapView, type RoadmapMilestoneView, type RoadmapObjectiveView, type RoadmapOpInput, type RoadmapPhaseView, type StaffRoadmapView } from '@radar/contracts';
import { Alert, Badge, Button, Card, cn, Dialog, Field, Input, PhaseBar, StatTile, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, CalendarClock, Check, CircleDot, Flag, MapPinned, Pencil, Plus, Target, Trash2, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { dayRange, jalaliDay } from '@/components/admin/programs/bits';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));
const STATE_TONE = { done: 'success', current: 'primary', upcoming: 'neutral' } as const;

type Edit = { send: (change: RoadmapOpInput) => Promise<boolean>; busy: boolean };

/** Progress tiles above a roadmap (Coach spec §3.4 A, Company spec §13.3 A). */
export function RoadmapSummary({ r }: { r: CompanyRoadmapView }) {
  const p = r.progress;
  const current = r.phases.findIndex((x) => x.state === 'current');
  return (
    <div className="space-y-4">
      {r.phases.length ? (
        <Card className="min-w-0 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-text-strong">مسیر برنامه</span>
            <span className="text-muted">{current >= 0 ? `فاز ${n(current + 1)} از ${n(r.phases.length)}` : `${n(r.phases.length)} فاز`}</span>
          </div>
          <PhaseBar steps={r.phases.map((x) => x.title)} current={current} />
        </Card>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="اهداف محقق‌شده" value={`${n(p.objectives.done)} از ${n(p.objectives.total)}`} hint={p.objectives.total ? `${n(Math.round((p.objectives.done / p.objectives.total) * 100))}٪ اهداف` : 'هدفی تعریف نشده'} />
        <StatTile label="نقاط عطف" value={`${n(p.milestones.done)} از ${n(p.milestones.total)}`} hint={p.milestones.overdue ? `${n(p.milestones.overdue)} مورد از مهلت گذشته` : 'هیچ موردی عقب نیست'} />
        <StatTile label="نقطه‌ی عطف بعدی" value={<span className="block text-lg leading-8 font-semibold">{p.next ? p.next.title : '—'}</span>} hint={p.next ? [p.next.phase, p.next.dueOn ? `مهلت ${jalaliDay(p.next.dueOn)}` : 'بدون مهلت'].join(' · ') : 'همه انجام شده‌اند'} />
      </div>
    </div>
  );
}

/** The phases of a company's roadmap, read-only or with the coach's edit controls. */
export function RoadmapPhases({ r, edit }: { r: CompanyRoadmapView; edit?: Edit }) {
  return (
    <ol className="space-y-4">
      {r.phases.map((p, i) => (
        <PhaseCard key={p.id} p={p} index={i} count={r.phases.length} edit={edit} />
      ))}
    </ol>
  );
}

function PhaseCard({ p, index, count, edit }: { p: RoadmapPhaseView; index: number; count: number; edit?: Edit }) {
  const [dialog, setDialog] = useState<null | 'edit' | 'remove' | 'objective' | 'milestone' | 'current'>(null);
  const range = dayRange(p.startsOn, p.endsOn);
  return (
    <li aria-label={`فاز ${n(index + 1)}: ${p.title}`}>
      <Card className={cn('min-w-0 overflow-hidden', p.state === 'current' && 'border-primary/50')}>
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-start">
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular', p.state === 'done' ? 'bg-success-soft text-success' : p.state === 'current' ? 'bg-primary text-black' : 'bg-surface-2 text-muted')}>
            {p.state === 'done' ? <Check className="size-5" aria-hidden /> : n(index + 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-text-strong">{p.title}</h3>
              <Badge tone={STATE_TONE[p.state]} dot>{ROADMAP_PHASE_STATE_LABELS[p.state]}</Badge>
            </div>
            {range ? <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted"><CalendarClock className="size-4" aria-hidden /> {range}</p> : null}
            {p.description ? <p className="mt-2 whitespace-pre-line text-[15px] leading-7 text-text">{p.description}</p> : null}
          </div>
          {edit ? (
            <div className="flex flex-wrap gap-1 sm:justify-end">
              {p.state !== 'current' ? <Button size="sm" variant="secondary" onClick={() => setDialog('current')}>فاز فعلی شود</Button> : null}
              <Button size="sm" variant="ghost" onClick={() => setDialog('edit')} aria-label={`ویرایش فاز ${p.title}`}><Pencil className="size-4" aria-hidden /></Button>
              <Button size="sm" variant="ghost" disabled={index === 0 || edit.busy} onClick={() => edit.send({ op: 'phase.move', phaseId: p.id, direction: 'up' })} aria-label={`جابه‌جایی ${p.title} به بالا`}><ArrowUp className="size-4" aria-hidden /></Button>
              <Button size="sm" variant="ghost" disabled={index === count - 1 || edit.busy} onClick={() => edit.send({ op: 'phase.move', phaseId: p.id, direction: 'down' })} aria-label={`جابه‌جایی ${p.title} به پایین`}><ArrowDown className="size-4" aria-hidden /></Button>
              <Button size="sm" variant="ghost" onClick={() => setDialog('remove')} aria-label={`حذف فاز ${p.title}`}><Trash2 className="size-4" aria-hidden /></Button>
            </div>
          ) : null}
        </div>
        <div className="grid gap-0 md:grid-cols-2">
          <Section title="اهداف" icon={<Target className="size-4" aria-hidden />} empty="هدفی برای این فاز تعریف نشده است." count={p.objectives.length} action={edit ? <Button size="sm" variant="ghost" onClick={() => setDialog('objective')}><Plus className="size-4" aria-hidden /> هدف</Button> : null}>
            {p.objectives.map((o) => <ObjectiveRow key={o.id} o={o} edit={edit} />)}
          </Section>
          <Section title="نقاط عطف" icon={<Flag className="size-4" aria-hidden />} empty="نقطه‌ی عطفی برای این فاز تعریف نشده است." count={p.milestones.length} className="border-t border-border md:border-r md:border-t-0" action={edit ? <Button size="sm" variant="ghost" onClick={() => setDialog('milestone')}><Plus className="size-4" aria-hidden /> نقطه‌ی عطف</Button> : null}>
            {p.milestones.map((m) => <MilestoneRow key={m.id} m={m} edit={edit} />)}
          </Section>
        </div>
        {p.deliverables.length ? (
          <div className="border-t border-border px-5 py-4">
            <div className="text-sm font-semibold text-text-strong">تحویلی‌ها و فعالیت‌های مورد انتظار</div>
            <ul className="mt-2 flex flex-wrap gap-2">
              {p.deliverables.map((d) => <li key={d} className="rounded-full bg-surface-2 px-3 py-1 text-[13.5px] text-text">{d}</li>)}
            </ul>
          </div>
        ) : null}
      </Card>
      {edit ? (
        <>
          <PhaseDialog open={dialog === 'edit'} onClose={() => setDialog(null)} edit={edit} phase={p} />
          <ReasonDialog open={dialog === 'remove'} onClose={() => setDialog(null)} edit={edit} title={`حذف فاز «${p.title}»؟`} note="اهداف و نقاط عطف این فاز هم کنار می‌روند؛ در سابقه می‌مانند." label="حذف فاز" danger required change={(reason) => ({ op: 'phase.remove', phaseId: p.id, reason })} />
          <ReasonDialog open={dialog === 'current'} onClose={() => setDialog(null)} edit={edit} title={`«${p.title}» فاز فعلی شود؟`} note="فازهای قبل از آن «انجام شد» نشان داده می‌شوند." label="فاز فعلی شود" change={(reason) => ({ op: 'phase.current', phaseId: p.id, reason })} />
          <ItemDialog open={dialog === 'objective'} onClose={() => setDialog(null)} edit={edit} kind="objective" phaseId={p.id} />
          <ItemDialog open={dialog === 'milestone'} onClose={() => setDialog(null)} edit={edit} kind="milestone" phaseId={p.id} />
        </>
      ) : null}
    </li>
  );
}

function Section({ title, icon, empty, count, action, className, children }: { title: string; icon: ReactNode; empty: string; count: number; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn('min-w-0 px-5 py-4', className)}>
      <div className="flex min-h-9 items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-text-strong"><span className="text-muted">{icon}</span> {title}</div>
        {action}
      </div>
      {count ? <ul className="mt-2 space-y-1">{children}</ul> : <p className="mt-2 text-sm text-muted">{empty}</p>}
    </div>
  );
}

function ObjectiveRow({ o, edit }: { o: RoadmapObjectiveView; edit?: Edit }) {
  const [dialog, setDialog] = useState<null | 'edit' | 'remove'>(null);
  const done = !!o.achievedAt;
  return (
    <li className="group flex items-start gap-2.5 rounded-[10px] py-1.5">
      {edit ? (
        <button type="button" role="checkbox" aria-checked={done} aria-label={`${o.title}: ${done ? 'محقق شده' : 'محقق نشده'}`} disabled={edit.busy} onClick={() => edit.send({ op: 'objective.achieved', objectiveId: o.id, achieved: !done })} className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border', done ? 'border-success bg-success text-white' : 'border-border-strong hover:border-primary')}>
          {done ? <Check className="size-4" aria-hidden /> : null}
        </button>
      ) : (
        <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', done ? 'bg-success-soft text-success' : 'text-muted')} aria-label={done ? 'محقق شده' : 'در جریان'}>
          {done ? <Check className="size-4" aria-hidden /> : <CircleDot className="size-4" aria-hidden />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className={cn('text-[15px] leading-7', done ? 'text-muted line-through decoration-1' : 'text-text-strong')}>{o.title}</div>
        {o.outcome ? <div className="text-[13px] leading-6 text-muted">نتیجه‌ی مورد انتظار: {o.outcome}</div> : null}
      </div>
      {edit ? (
        <div className="flex shrink-0">
          <Button size="sm" variant="ghost" onClick={() => setDialog('edit')} aria-label={`ویرایش هدف ${o.title}`}><Pencil className="size-4" aria-hidden /></Button>
          <Button size="sm" variant="ghost" onClick={() => setDialog('remove')} aria-label={`حذف هدف ${o.title}`}><Trash2 className="size-4" aria-hidden /></Button>
          <ItemDialog open={dialog === 'edit'} onClose={() => setDialog(null)} edit={edit} kind="objective" item={o} />
          <ReasonDialog open={dialog === 'remove'} onClose={() => setDialog(null)} edit={edit} title={`حذف هدف «${o.title}»؟`} label="حذف هدف" danger required change={(reason) => ({ op: 'objective.remove', objectiveId: o.id, reason })} />
        </div>
      ) : null}
    </li>
  );
}

function MilestoneRow({ m, edit }: { m: RoadmapMilestoneView; edit?: Edit }) {
  const [dialog, setDialog] = useState<null | 'edit' | 'remove'>(null);
  const done = !!m.achievedAt;
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      {edit ? (
        <button type="button" role="checkbox" aria-checked={done} aria-label={`${m.title}: ${done ? 'انجام شده' : 'انجام نشده'}`} disabled={edit.busy} onClick={() => edit.send({ op: 'milestone.achieved', milestoneId: m.id, achieved: !done })} className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-[7px] border', done ? 'border-success bg-success text-white' : 'border-border-strong hover:border-primary')}>
          {done ? <Check className="size-4" aria-hidden /> : null}
        </button>
      ) : (
        <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-[7px]', done ? 'bg-success-soft text-success' : m.overdue ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-muted')} aria-hidden>
          {done ? <Check className="size-4" /> : m.overdue ? <TriangleAlert className="size-3.5" /> : <Flag className="size-3.5" />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className={cn('text-[15px] leading-7', done ? 'text-muted line-through decoration-1' : 'text-text-strong')}>{m.title}</div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <span>{m.dueOn ? `مهلت ${jalaliDay(m.dueOn)}` : 'بدون مهلت'}</span>
          {m.overdue ? <Badge tone="danger">از مهلت گذشته</Badge> : null}
          {done ? <span className="text-success">انجام شد</span> : null}
        </div>
      </div>
      {edit ? (
        <div className="flex shrink-0">
          <Button size="sm" variant="ghost" onClick={() => setDialog('edit')} aria-label={`ویرایش نقطه‌ی عطف ${m.title}`}><Pencil className="size-4" aria-hidden /></Button>
          <Button size="sm" variant="ghost" onClick={() => setDialog('remove')} aria-label={`حذف نقطه‌ی عطف ${m.title}`}><Trash2 className="size-4" aria-hidden /></Button>
          <ItemDialog open={dialog === 'edit'} onClose={() => setDialog(null)} edit={edit} kind="milestone" item={m} />
          <ReasonDialog open={dialog === 'remove'} onClose={() => setDialog(null)} edit={edit} title={`حذف نقطه‌ی عطف «${m.title}»؟`} label="حذف" danger required change={(reason) => ({ op: 'milestone.remove', milestoneId: m.id, reason })} />
        </div>
      ) : null}
    </li>
  );
}

// ─── Coach dialogs ───────────────────────────────────────────────────────────

function Footer({ onClose, busy, label, danger, disabled, onConfirm }: { onClose: () => void; busy: boolean; label: string; danger?: boolean; disabled?: boolean; onConfirm: () => void }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose} disabled={busy}>انصراف</Button>
      <Button variant={danger ? 'destructive' : 'accent'} onClick={onConfirm} loading={busy} disabled={disabled}>{label}</Button>
    </>
  );
}

function ReasonDialog({ open, onClose, edit, title, note, label, danger, required, change }: { open: boolean; onClose: () => void; edit: Edit; title: string; note?: string; label: string; danger?: boolean; required?: boolean; change: (reason: string) => RoadmapOpInput }) {
  const [reason, setReason] = useState('');
  const rid = useId();
  return (
    <Dialog open={open} onClose={onClose} title={title} footer={<Footer onClose={onClose} busy={edit.busy} label={label} danger={danger} disabled={required && reason.trim().length < 5} onConfirm={async () => { if (await edit.send(change(reason))) { setReason(''); onClose(); } }} />}>
      {note ? <p className="text-[15px] leading-7 text-muted">{note}</p> : null}
       <Field id={rid} label="دلیل" optional={!required} required={required} hint="در سابقه‌ی تغییرات نقشه‌ی راه ثبت می‌شود؛ شرکت آن را نمی‌بیند.">
        <Textarea id={rid} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Dialog>
  );
}

function ItemDialog({ open, onClose, edit, kind, phaseId, item }: { open: boolean; onClose: () => void; edit: Edit; kind: 'objective' | 'milestone'; phaseId?: string; item?: RoadmapObjectiveView | RoadmapMilestoneView }) {
  const o = kind === 'objective' ? (item as RoadmapObjectiveView | undefined) : undefined;
  const m = kind === 'milestone' ? (item as RoadmapMilestoneView | undefined) : undefined;
  const [title, setTitle] = useState(item?.title ?? '');
  const [outcome, setOutcome] = useState(o?.outcome ?? '');
  const [dueOn, setDueOn] = useState(m?.dueOn ?? '');
  const [reason, setReason] = useState('');
  const needsReason = !!m?.dueOn && dueOn !== m.dueOn;
  const id = `${kind}-${item?.id ?? phaseId}`;
  const send = async () => {
    const change: RoadmapOpInput =
      kind === 'objective'
        ? o
          ? { op: 'objective.update', objectiveId: o.id, title, outcome, reason }
          : { op: 'objective.add', phaseId: phaseId!, title, outcome }
        : m
          ? { op: 'milestone.update', milestoneId: m.id, title, dueOn, reason }
          : { op: 'milestone.add', phaseId: phaseId!, title, dueOn };
    if (await edit.send(change)) {
      if (!item) {
        setTitle('');
        setOutcome('');
        setDueOn('');
      }
      setReason('');
      onClose();
    }
  };
  const label = kind === 'objective' ? 'هدف' : 'نقطه‌ی عطف';
  return (
    <Dialog open={open} onClose={onClose} title={item ? `ویرایش ${label}` : `${label} تازه`} footer={<Footer onClose={onClose} busy={edit.busy} label={item ? 'ذخیره' : 'افزودن'} disabled={title.trim().length < 3 || (needsReason && reason.trim().length < 5)} onConfirm={send} />}>
      <div className="space-y-4">
        <Field id={`${id}-title`} label={kind === 'objective' ? 'هدف' : 'عنوان نقطه‌ی عطف'} required>
          <Input id={`${id}-title`} value={title} maxLength={kind === 'objective' ? 300 : 200} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {kind === 'objective' ? (
          <Field id={`${id}-outcome`} label="نتیجه‌ی مورد انتظار" optional>
            <Textarea id={`${id}-outcome`} rows={2} maxLength={1000} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
          </Field>
        ) : (
          <div className="space-y-1.5">
            <label id={`${id}-due-label`} htmlFor={`${id}-due`} className="block text-sm font-medium text-text-strong">مهلت <span className="font-normal text-muted">(اختیاری)</span></label>
            <JalaliDateField id={`${id}-due`} label="مهلت" value={dueOn} onChange={setDueOn} />
          </div>
        )}
        {item ? (
          <Field id={`${id}-reason`} label="دلیل تغییر" optional={!needsReason} required={needsReason} hint={needsReason ? 'تغییر مهلت بدون دلیل ثبت نمی‌شود.' : 'در سابقه‌ی تغییرات ثبت می‌شود.'}>
            <Textarea id={`${id}-reason`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        ) : null}
      </div>
    </Dialog>
  );
}

export function PhaseDialog({ open, onClose, edit, phase }: { open: boolean; onClose: () => void; edit: Edit; phase?: RoadmapPhaseView }) {
  const [title, setTitle] = useState(phase?.title ?? '');
  const [description, setDescription] = useState(phase?.description ?? '');
  const [deliverables, setDeliverables] = useState((phase?.deliverables ?? []).join('\n'));
  const [startsOn, setStartsOn] = useState(phase?.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(phase?.endsOn ?? '');
  const [reason, setReason] = useState('');
  const datesChanged = !!phase && (startsOn !== (phase.startsOn ?? '') || endsOn !== (phase.endsOn ?? ''));
  const id = `phase-${phase?.id ?? 'new'}`;
  const send = async () => {
    const fields = { title, description, deliverables: deliverables.split('\n'), startsOn, endsOn, reason };
    if (await edit.send(phase ? { op: 'phase.update', phaseId: phase.id, ...fields } : { op: 'phase.add', ...fields })) {
      if (!phase) {
        setTitle('');
        setDescription('');
        setDeliverables('');
        setStartsOn('');
        setEndsOn('');
      }
      setReason('');
      onClose();
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title={phase ? `ویرایش فاز «${phase.title}»` : 'فاز تازه'} footer={<Footer onClose={onClose} busy={edit.busy} label={phase ? 'ذخیره' : 'افزودن فاز'} disabled={title.trim().length < 3 || (datesChanged && reason.trim().length < 5)} onConfirm={send} />}>
      <div className="space-y-4">
        <Field id={`${id}-title`} label="عنوان فاز" required>
          <Input id={`${id}-title`} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id={`${id}-desc`} label="توضیح" optional>
          <Textarea id={`${id}-desc`} rows={3} maxLength={1500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field id={`${id}-deliv`} label="تحویلی‌ها" optional hint="هر مورد در یک خط.">
          <Textarea id={`${id}-deliv`} rows={3} value={deliverables} onChange={(e) => setDeliverables(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label id={`${id}-start-label`} htmlFor={`${id}-start`} className="block text-sm font-medium text-text-strong">شروع <span className="font-normal text-muted">(اختیاری)</span></label>
            <JalaliDateField id={`${id}-start`} label="شروع" value={startsOn} onChange={setStartsOn} />
          </div>
          <div className="space-y-1.5">
            <label id={`${id}-end-label`} htmlFor={`${id}-end`} className="block text-sm font-medium text-text-strong">پایان <span className="font-normal text-muted">(اختیاری)</span></label>
            <JalaliDateField id={`${id}-end`} label="پایان" value={endsOn} onChange={setEndsOn} />
          </div>
        </div>
        {phase || datesChanged ? (
          <Field id={`${id}-reason`} label="دلیل تغییر" optional={!datesChanged} required={datesChanged} hint={datesChanged ? 'تغییر زمان‌بندی بدون دلیل ثبت نمی‌شود.' : 'در سابقه‌ی تغییرات ثبت می‌شود.'}>
            <Textarea id={`${id}-reason`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        ) : null}
      </div>
    </Dialog>
  );
}

/** Coach › one company's roadmap: summary, editable phases and the change history (Coach spec §3.4 A–B). */
export function CoachRoadmap({ initial }: { initial: StaffRoadmapView }) {
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const send = async (change: RoadmapOpInput) => {
    setBusy(true);
    setError(null);
    try {
      setView(await api<StaffRoadmapView>(`/coach/monitoring/${view.companyId}/roadmap`, { method: 'POST', body: { version: view.roadmap?.updatedAt ?? '', change } }));
      return true;
    } catch (e) {
      const err = e as ClientApiError;
      setError(Object.values(err.fields ?? {})[0] ?? err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const edit = view.editable ? { send, busy } : undefined;
  const r = view.roadmap;
  return (
    <div className="space-y-6">
      {error ? <Alert tone="danger" title="تغییر ثبت نشد">{error}</Alert> : null}
      {view.graduated ? <Alert tone="info" title="فقط‌خواندنی">این شرکت فارغ‌التحصیل شده است؛ نقشه‌ی راهش به‌عنوان سابقه نگه داشته می‌شود.</Alert> : null}
      {r ? (
        <>
          <RoadmapSummary r={r} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">فازها، اهداف و نقاط عطف</h2>
                {edit ? <Button variant="secondary" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" aria-hidden /> فاز تازه</Button> : null}
              </div>
              {r.phases.length ? <RoadmapPhases r={r} edit={edit} /> : <Card className="p-6 text-center text-muted">هنوز فازی ندارد. با «فاز تازه» شروع کنید.</Card>}
            </div>
            <History view={view} />
          </div>
          {edit ? <PhaseDialog open={adding} onClose={() => setAdding(false)} edit={edit} /> : null}
        </>
      ) : (
        <Card className="flex flex-col items-center px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-link"><MapPinned className="size-6" aria-hidden /></span>
          <h2 className="mt-4 text-lg font-semibold">این شرکت هنوز نقشه‌ی راه ندارد</h2>
          <p className="mt-1 max-w-md text-sm leading-7 text-muted">برای این برنامه الگوی نقشه‌ی راه تعریف نشده است. می‌توانید نقشه‌ی راه این شرکت را از صفر بسازید؛ مدیر برنامه هم می‌تواند الگو را در تنظیمات برنامه تعریف کند.</p>
          {edit ? <Button variant="accent" className="mt-5" onClick={() => send({ op: 'start' })} loading={busy}><Plus className="size-4" aria-hidden /> ساختن نقشه‌ی راه</Button> : null}
        </Card>
      )}
    </div>
  );
}

function History({ view }: { view: StaffRoadmapView }) {
  return (
    <Card className="min-w-0 self-start">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold">سابقه‌ی تغییرات</h2>
        <p className="mt-0.5 text-sm text-muted">داخلی؛ شرکت فقط نتیجه را می‌بیند.</p>
      </div>
      {view.changes.length ? (
        <ol className="max-h-[640px] divide-y divide-border overflow-y-auto">
          {view.changes.map((c) => (
            <li key={c.id} className="px-5 py-3">
              <div className="text-[14.5px] leading-7 text-text-strong">{c.summary}</div>
              {c.reason ? <div className="text-[13.5px] leading-6 text-text">دلیل: {c.reason}</div> : null}
              <div className="text-[12.5px] text-muted">{[c.by?.fullName, new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date(c.at))].filter(Boolean).join(' · ')}</div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-5 py-6 text-sm text-muted">تغییری ثبت نشده است.</p>
      )}
    </Card>
  );
}
