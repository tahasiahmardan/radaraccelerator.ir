'use client';

import { PROJECT_EVALUATION_LIMITS as L, type CoachProjectEvaluationsView } from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Select, Textarea } from '@radar/ui';
import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate } from '@/lib/format';
import { coachEvaluationHref } from './paths';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long' });
const OTHER = 'other';

/** Coach: ask the council to evaluate a completed milestone or project (Council §3.3: "requested by the coach upon completion"). */
export function RequestEvaluationForm({ view }: { view: CoachProjectEvaluationsView }) {
  const router = useRouter();
  const [choice, setChoice] = useState(view.milestones[0]?.id ?? OTHER);
  const [title, setTitle] = useState(view.milestones[0]?.title ?? '');
  const [summary, setSummary] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const pick = (id: string) => {
    setChoice(id);
    const m = view.milestones.find((x) => x.id === id);
    setTitle(m ? m.title : '');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (title.trim().length < L.titleMin) local.title = 'عنوان پروژه را بنویسید.';
    if (summary.trim().length < L.summaryMin) local.summary = `شرح تکمیل دست‌کم ${L.summaryMin.toLocaleString('fa-IR')} نویسه است.`;
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>(`/coach/monitoring/${view.companyId}/evaluations`, { method: 'POST', body: { milestoneId: choice === OTHER ? null : choice, title: title.trim(), summary: summary.trim(), note: note.trim() } });
      router.push(coachEvaluationHref(view.companyId, id));
    } catch (err) {
      const x = err as ClientApiError;
      setError(x.message);
      setErrors(x.fields ?? {});
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 md:p-6">
      <h2 className="text-lg font-semibold">درخواست ارزیابی از شورا</h2>
      <p className="mt-1 text-sm leading-7 text-muted">پس از تکمیل یک نقطه‌ی عطف یا پروژه، از شورای راهبردی بخواهید آن را با فرم ارزیابی برنامه بسنجد. هر عضو جداگانه ارزیابی می‌کند.</p>
      <form className="mt-5 space-y-5" onSubmit={submit} noValidate>
        <Field id="pe-milestone" label="موضوع ارزیابی" required hint={view.milestones.length ? undefined : 'نقطه‌ی عطف انجام‌شده‌ای که هنوز ارزیابی نشده باشد نیست؛ پروژه را خودتان شرح دهید.'} error={errors.milestoneId}>
          <Select id="pe-milestone" value={choice} onChange={(e) => pick(e.target.value)}>
            {view.milestones.map((m) => (
              <option key={m.id} value={m.id}>نقطه‌ی عطف: {m.title} ({m.phase}، {day(m.achievedAt)})</option>
            ))}
            <option value={OTHER}>پروژه‌ی دیگر (شرح می‌دهم)</option>
          </Select>
        </Field>
        <Field id="pe-title" label="عنوان پروژه" required error={errors.title}>
          <Input id="pe-title" maxLength={L.titleMax} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} />
        </Field>
        <Field id="pe-summary" label="شرح تکمیل" required hint="چه انجام شد، چه تحویل داده شد و نتیجه چه بود." error={errors.summary}>
          <Textarea id="pe-summary" rows={5} maxLength={L.summaryMax} value={summary} onChange={(e) => setSummary(e.target.value)} aria-invalid={!!errors.summary} />
        </Field>
        <Field id="pe-note" label="پیام به شورا" optional hint="نکته‌ای که شورا باید به آن توجه کند." error={errors.note}>
          <Textarea id="pe-note" rows={3} maxLength={L.noteMax} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error ? <Alert tone="danger" title="درخواست فرستاده نشد">{error}</Alert> : null}
        <div className="flex justify-end">
          <Button variant="accent" type="submit" loading={busy}>
            <Send className="size-4" aria-hidden />
            فرستادن به شورا
          </Button>
        </div>
      </form>
    </Card>
  );
}
