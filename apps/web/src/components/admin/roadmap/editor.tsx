'use client';

import { ROADMAP_MAX_ITEMS, ROADMAP_MAX_PHASES, type ProgramRoadmapView, type TemplatePhase } from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, Flag, Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));
type Draft = { key: number; title: string; description: string; objectives: string; deliverables: string; startsOn: string; endsOn: string; milestones: { key: number; title: string; dueOn: string }[] };
let seq = 0;
const toDraft = (p: TemplatePhase): Draft => ({ key: ++seq, title: p.title, description: p.description, objectives: p.objectives.join('\n'), deliverables: p.deliverables.join('\n'), startsOn: p.startsOn ?? '', endsOn: p.endsOn ?? '', milestones: p.milestones.map((m) => ({ key: ++seq, title: m.title, dueOn: m.dueOn ?? '' })) });
const empty = (): Draft => ({ key: ++seq, title: '', description: '', objectives: '', deliverables: '', startsOn: '', endsOn: '', milestones: [] });
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Admin › program › roadmap template: phases, objectives, deliverables and milestones (Admin spec §4.3 D, P-42). */
export function RoadmapTemplateEditor({ initial }: { initial: ProgramRoadmapView }) {
  const [view, setView] = useState(initial);
  const [phases, setPhases] = useState<Draft[]>(() => initial.phases.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const ro = !view.editable;

  const change = (next: Draft[]) => {
    setPhases(next);
    setDirty(true);
    setSaved(false);
  };
  const patch = (i: number, p: Partial<Draft>) => change(phases.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...phases];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    change(next);
  };

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const v = await api<ProgramRoadmapView>(`/admin/programs/${view.programId}/roadmap`, {
        method: 'PUT',
        body: { version: view.version, phases: phases.map((p) => ({ title: p.title, description: p.description, objectives: lines(p.objectives), deliverables: lines(p.deliverables), startsOn: p.startsOn, endsOn: p.endsOn, milestones: p.milestones.map((m) => ({ title: m.title, dueOn: m.dueOn })) })) },
      });
      setView(v);
      setPhases(v.phases.map(toDraft));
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
      <Alert tone="info" title="این الگو برای شرکت‌هایی است که از این به بعد پذیرفته می‌شوند">
        {view.companyRoadmaps ? `${n(view.companyRoadmaps)} شرکت نقشه‌ی راه خودشان را دارند و تغییر الگو به آن‌ها نمی‌رسد؛ کوچ‌ها نقشه‌ی راه هر شرکت را جداگانه تنظیم می‌کنند.` : 'هر شرکت بعد از پذیرش یک نسخه از این الگو می‌گیرد و کوچ‌ها آن را برای همان شرکت تنظیم می‌کنند.'}
      </Alert>
      {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
      {saved ? <Alert tone="success" title="ذخیره شد">نقشه‌ی راه برنامه به‌روز شد.</Alert> : null}

      {phases.length ? (
        <ol className="space-y-4">
          {phases.map((p, i) => (
            <li key={p.key} aria-label={`فاز ${n(i + 1)}`}>
              <Card className="min-w-0 p-5 md:p-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-full bg-primary text-sm font-bold text-black tabular">{n(i + 1)}</span>
                    <h2 className="text-lg font-semibold">{p.title || 'فاز تازه'}</h2>
                  </div>
                  {!ro ? (
                    <div className="flex">
                      <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`جابه‌جایی فاز ${n(i + 1)} به بالا`}><ArrowUp className="size-4" aria-hidden /></Button>
                      <Button size="sm" variant="ghost" disabled={i === phases.length - 1} onClick={() => move(i, 1)} aria-label={`جابه‌جایی فاز ${n(i + 1)} به پایین`}><ArrowDown className="size-4" aria-hidden /></Button>
                      <Button size="sm" variant="ghost" onClick={() => change(phases.filter((_, j) => j !== i))} aria-label={`حذف فاز ${n(i + 1)}`}><Trash2 className="size-4" aria-hidden /></Button>
                    </div>
                  ) : null}
                </div>
                <fieldset disabled={ro} className="grid min-w-0 gap-4 lg:grid-cols-2">
                  <Field id={`ph-${p.key}-title`} label="عنوان فاز" required error={fe(`phases.${i}.title`)}>
                    <Input id={`ph-${p.key}-title`} value={p.title} maxLength={120} onChange={(e) => patch(i, { title: e.target.value })} />
                  </Field>
                  <div className="grid min-w-0 gap-4 2xl:grid-cols-2">
                    <div className="min-w-0 space-y-1.5">
                      <label id={`ph-${p.key}-start-label`} htmlFor={`ph-${p.key}-start`} className="block text-sm font-medium text-text-strong">شروع <span className="font-normal text-muted">(اختیاری)</span></label>
                      <JalaliDateField id={`ph-${p.key}-start`} label="شروع فاز" value={p.startsOn} onChange={(v) => patch(i, { startsOn: v })} />
                    </div>
                    <div className="space-y-1.5">
                      <label id={`ph-${p.key}-end-label`} htmlFor={`ph-${p.key}-end`} className="block text-sm font-medium text-text-strong">پایان <span className="font-normal text-muted">(اختیاری)</span></label>
                      <JalaliDateField id={`ph-${p.key}-end`} label="پایان فاز" value={p.endsOn} onChange={(v) => patch(i, { endsOn: v })} invalid={!!fe(`phases.${i}.endsOn`)} />
                      {fe(`phases.${i}.endsOn`) ? <p className="text-[13px] text-danger">{fe(`phases.${i}.endsOn`)}</p> : null}
                    </div>
                  </div>
                  <Field id={`ph-${p.key}-desc`} label="توضیح" optional className="lg:col-span-2">
                    <Textarea id={`ph-${p.key}-desc`} rows={2} maxLength={1500} value={p.description} onChange={(e) => patch(i, { description: e.target.value })} />
                  </Field>
                  <Field id={`ph-${p.key}-obj`} label="اهداف" optional hint={`هر هدف در یک خط؛ حداکثر ${n(ROADMAP_MAX_ITEMS)}.`}>
                    <Textarea id={`ph-${p.key}-obj`} rows={4} value={p.objectives} onChange={(e) => patch(i, { objectives: e.target.value })} />
                  </Field>
                  <Field id={`ph-${p.key}-del`} label="تحویلی‌ها و فعالیت‌های مورد انتظار" optional hint="هر مورد در یک خط.">
                    <Textarea id={`ph-${p.key}-del`} rows={4} value={p.deliverables} onChange={(e) => patch(i, { deliverables: e.target.value })} />
                  </Field>
                  <div className="lg:col-span-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-text-strong"><Flag className="size-4 text-muted" aria-hidden /> نقاط عطف</div>
                    {p.milestones.length ? (
                      <ul className="mt-2 space-y-3">
                        {p.milestones.map((m, k) => (
                          <li key={m.key} className="grid min-w-0 gap-3 rounded-[12px] border border-border p-3 xl:grid-cols-[1fr_auto_auto] xl:items-end">
                            <Field id={`ms-${m.key}-title`} label={`نقطه‌ی عطف ${n(k + 1)}`} error={fe(`phases.${i}.milestones.${k}.title`)}>
                              <Input id={`ms-${m.key}-title`} value={m.title} maxLength={200} onChange={(e) => patch(i, { milestones: p.milestones.map((x, j) => (j === k ? { ...x, title: e.target.value } : x)) })} />
                            </Field>
                            <div className="space-y-1.5">
                              <label id={`ms-${m.key}-due-label`} htmlFor={`ms-${m.key}-due`} className="block text-sm font-medium text-text-strong">مهلت <span className="font-normal text-muted">(اختیاری)</span></label>
                              <JalaliDateField id={`ms-${m.key}-due`} label={`مهلت نقطه‌ی عطف ${n(k + 1)}`} value={m.dueOn} onChange={(v) => patch(i, { milestones: p.milestones.map((x, j) => (j === k ? { ...x, dueOn: v } : x)) })} />
                            </div>
                            {!ro ? <Button variant="ghost" onClick={() => patch(i, { milestones: p.milestones.filter((_, j) => j !== k) })} aria-label={`حذف نقطه‌ی عطف ${n(k + 1)}`}><Trash2 className="size-4" aria-hidden /></Button> : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-muted">نقطه‌ی عطفی تعریف نشده است.</p>
                    )}
                    {!ro && p.milestones.length < ROADMAP_MAX_ITEMS ? (
                      <Button size="sm" variant="secondary" className="mt-3" onClick={() => patch(i, { milestones: [...p.milestones, { key: ++seq, title: '', dueOn: '' }] })}><Plus className="size-4" aria-hidden /> نقطه‌ی عطف</Button>
                    ) : null}
                  </div>
                </fieldset>
              </Card>
            </li>
          ))}
        </ol>
      ) : (
        <Card className="px-6 py-12 text-center">
          <div className="font-semibold text-text-strong">این برنامه هنوز نقشه‌ی راه ندارد</div>
          <p className="mx-auto mt-1 max-w-md text-sm leading-7 text-muted">فازهای برنامه را با اهداف، تحویلی‌ها و نقاط عطفشان تعریف کنید. بدون الگو، کوچ‌ها نقشه‌ی راه هر شرکت را از صفر می‌سازند.</p>
        </Card>
      )}

      {!ro ? (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/95 px-1 py-3 backdrop-blur">
          <Button variant="secondary" onClick={() => change([...phases, empty()])} disabled={phases.length >= ROADMAP_MAX_PHASES}><Plus className="size-4" aria-hidden /> فاز تازه</Button>
          <div className="flex items-center gap-3">
            {dirty ? <span className="text-sm text-muted">تغییرات ذخیره نشده</span> : null}
            <Button variant="accent" onClick={save} loading={busy} disabled={!dirty}><Save className="size-4" aria-hidden /> ذخیره‌ی نقشه‌ی راه</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
