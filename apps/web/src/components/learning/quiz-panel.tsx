'use client';

import type { CompanyLessonView, QuizForLearner } from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, Radio } from '@radar/ui';
import { CheckCircle2, ClipboardCheck, LoaderCircle, XCircle } from 'lucide-react';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate } from '@/lib/format';
import { n } from './bits';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });
const pct = (v: number) => `${v.toLocaleString('fa-IR')}٪`;

/** Company › lesson › end-of-lesson quiz (P-46). The learner never sees which options are right, only which questions were. */
export function QuizPanel({ v, onResult }: { v: CompanyLessonView & { quiz: QuizForLearner }; onResult: (v: CompanyLessonView) => void }) {
  const q = v.quiz;
  const [answers, setAnswers] = useState<Record<string, string[]>>(() => q.last?.answers ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Record<string, string>>({});
  const last = q.last;
  const can = v.canAttempt;

  async function send() {
    setBusy(true);
    setError(null);
    setMissing({});
    try {
      const next = await api<CompanyLessonView>(`/workspace/company/learning/courses/${v.course.id}/lessons/${v.lesson.id}/quiz`, { method: 'POST', body: { answers } });
      onResult(next);
      if (next.quiz?.last) setAnswers(next.quiz.last.answers);
    } catch (e) {
      const err = e as ClientApiError;
      setMissing(err.fields ?? {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const toggle = (qid: string, oid: string, multiple: boolean, on: boolean) =>
    setAnswers((a) => ({ ...a, [qid]: multiple ? (on ? [...(a[qid] ?? []), oid] : (a[qid] ?? []).filter((x) => x !== oid)) : [oid] }));

  return (
    <Card id="quiz" className="min-w-0 scroll-mt-24 overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardCheck className="size-5 text-muted" aria-hidden /> آزمون پایان درس</h2>
        <span className="text-sm text-muted">{`${n(q.questions.length)} پرسش · حد قبولی ${pct(q.passPercent)}`}</span>
      </div>
      <div className="space-y-4 p-5">
        {last ? (
          <Alert tone={last.passed ? 'success' : 'warning'} title={last.passed ? `قبول شدید: ${pct(last.score)}` : `این بار ${pct(last.score)}؛ برای قبولی ${pct(q.passPercent)} لازم است`}>
            {`${last.passed ? 'درس برای شرکت شما تمام شد.' : can ? 'پرسش‌هایی که نادرست بود علامت خورده است؛ دوباره تلاش کنید.' : ''} آخرین تلاش: ${day(last.at)}، توسط ${last.by}؛ تاکنون ${n(q.attempts)} بار تلاش`}
          </Alert>
        ) : null}
        {error ? <Alert tone="danger" title={error} /> : null}
        <ol className="space-y-5">
          {q.questions.map((qq, i) => {
            const mark = last ? last.correct[qq.id] : undefined;
            return (
              <li key={qq.id}>
                <fieldset aria-describedby={missing[qq.id] ? `qz-${qq.id}-err` : undefined}>
                  <legend className="flex items-start gap-2 text-[15px] font-medium text-text-strong">
                    <span className="tabular text-muted">{`${n(i + 1)}.`}</span>
                    <span className="flex-1">{qq.text}{qq.multiple ? <span className="ms-2 text-[13px] font-normal text-muted">(همه‌ی گزینه‌های درست)</span> : null}</span>
                    {mark === undefined ? null : mark ? (
                      <Badge tone="success"><CheckCircle2 className="size-3.5" aria-hidden /> درست</Badge>
                    ) : (
                      <Badge tone="danger"><XCircle className="size-3.5" aria-hidden /> نادرست</Badge>
                    )}
                  </legend>
                  <div className="mt-1 grid gap-0.5 ps-6">
                    {qq.options.map((o) => {
                      const checked = (answers[qq.id] ?? []).includes(o.id);
                      return qq.multiple ? (
                        <Checkbox key={o.id} label={o.text} checked={checked} disabled={!can || busy} onChange={(e) => toggle(qq.id, o.id, true, e.target.checked)} />
                      ) : (
                        <Radio key={o.id} name={`qz-${qq.id}`} label={o.text} checked={checked} disabled={!can || busy} onChange={() => toggle(qq.id, o.id, false, true)} />
                      );
                    })}
                  </div>
                  {missing[qq.id] ? <p id={`qz-${qq.id}-err`} className="ps-6 text-[13px] text-danger">{missing[qq.id]}</p> : null}
                </fieldset>
              </li>
            );
          })}
        </ol>
        {can ? (
          <div className="flex justify-end">
            <Button variant="accent" onClick={send} disabled={busy} aria-busy={busy}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <ClipboardCheck aria-hidden />} {busy ? 'در حال بررسی…' : last ? 'ارسال دوباره' : 'ارسال پاسخ‌ها'}
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
