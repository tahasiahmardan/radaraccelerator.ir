'use client';

import { REPORT_SUBMITTER_LABELS, type ReportSubmissionView, type StaffReportDetail, type StaffReportsView } from '@radar/contracts';
import { Alert, Button, Card, Field, StatTile, Textarea } from '@radar/ui';
import { Check, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { coachReportHref } from '@/components/tasks/paths';
import { DueText, dayTime, n } from '@/components/tasks/bits';
import { api, type ClientApiError } from '@/lib/client-api';
import { AnswersView, periodText, ReportHistory, ReportList, ReportStatusBadge, UpcomingReports } from './bits';

const firstError = (e: ClientApiError) => Object.values(e.fields ?? {})[0] ?? e.message;

/** Coach › one company › periodic reports (Coach spec §3.4 D). */
export function CoachReportsBoard({ v }: { v: StaffReportsView }) {
  const c = v.counts;
  return (
    <div className="space-y-6">
      {v.graduated ? <Alert tone="info" title="شرکت فارغ‌التحصیل">گزارش‌ها فقط برای مشاهده‌اند.</Alert> : null}
      {!v.configured && !v.reports.length ? <Alert tone="info" title="برای این برنامه گزارش دوره‌ای تعریف نشده است">مدیر برنامه گزارش‌ها، مهلت‌ها و یادآورها را در تنظیمات برنامه زمان‌بندی می‌کند.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="منتظر بررسی شما" value={n(c.submitted)} hint={c.submitted ? 'از قدیمی‌ترین شروع کنید' : 'گزارشی منتظر نیست'} />
        <StatTile label="ارسال‌نشده" value={n(c.due + c.draft)} hint={c.overdue ? `${n(c.overdue)} مورد از مهلت گذشته` : 'هیچ گزارشی عقب نیست'} />
        <StatTile label="منتظر اصلاح شرکت" value={n(c.revision)} hint="بعد از اصلاح دوباره می‌آید" />
        <StatTile label="تأییدشده" value={n(c.accepted)} hint={`از ${n(v.reports.length)} گزارش`} />
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        <ReportList reports={v.reports} href={(k) => coachReportHref(v.companyId, k)} staff empty={{ title: 'هنوز گزارشی برای این شرکت باز نشده است', text: 'هر دوره‌ی گزارش که باز شود این‌جا می‌آید؛ شرکت فرم را پر می‌کند و شما بررسی می‌کنید.' }} />
        <UpcomingReports items={v.upcoming} />
      </Card>
    </div>
  );
}

function ReviewForm({ r, s, onDone }: { r: StaffReportDetail; s: ReportSubmissionView; onDone: (d: StaffReportDetail) => void }) {
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState<null | 'accepted' | 'revision'>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  async function send(verdict: 'accepted' | 'revision') {
    setBusy(verdict);
    setError(null);
    try {
      onDone(await api<StaffReportDetail>(`/coach/monitoring/${r.companyId}/reports/${r.activityId}~${r.dueOn}/review`, { method: 'POST', body: { submissionId: s.id, verdict, feedback } }));
      setFeedback('');
    } catch (e) {
      setError(firstError(e as ClientApiError));
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="mt-4 space-y-3 rounded-[12px] border border-primary/40 bg-primary-soft/40 p-4">
      <div className="font-semibold text-text-strong">بررسی این گزارش</div>
      {error ? <Alert tone="danger" title="ثبت نشد">{error}</Alert> : null}
      <Field id={id} label="بازخورد برای شرکت" hint="برای درخواست اصلاح لازم است؛ بنویسید دقیقاً چه چیزی تغییر کند. برای تأیید اختیاری است.">
        <Textarea id={id} rows={3} maxLength={3000} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => send('revision')} loading={busy === 'revision'} disabled={!!busy || feedback.trim().length < 10}><Undo2 className="size-4" aria-hidden /> درخواست اصلاح</Button>
        <Button variant="accent" onClick={() => send('accepted')} loading={busy === 'accepted'} disabled={!!busy}><Check className="size-4" aria-hidden /> تأیید نهایی</Button>
      </div>
    </div>
  );
}

/** Coach › one report: the newest answers with the review form, the history and the facts. */
export function CoachReportPanel({ initial }: { initial: StaffReportDetail }) {
  const [r, setR] = useState(initial);
  const router = useRouter();
  const update = (next: StaffReportDetail) => {
    setR(next);
    router.refresh();
  };
  const fileHref = (fid: string) => `/api/coach/monitoring/${r.companyId}/reports/${r.activityId}~${r.dueOn}/files/${fid}`;
  const latest = r.submissionsList[0];
  const pending = r.status === 'submitted' ? latest : undefined;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-6">
        {r.status === 'accepted' ? <Alert tone="success" title="تأیید نهایی شد">نتیجه‌ی نهایی این گزارش ثبت شده است.</Alert> : null}
        {r.status === 'revision' ? <Alert tone="warning" title="منتظر اصلاح شرکت">بعد از ارسال دوباره، نسخه‌ی تازه این‌جا برای بررسی می‌آید.</Alert> : null}
        {!latest ? (
          <Card className="px-6 py-12 text-center">
            <div className="font-semibold text-text-strong">شرکت هنوز این گزارش را نفرستاده است</div>
            <p className="mt-1 text-sm text-muted">{r.overdue ? 'مهلت گذشته است؛ می‌توانید با شرکت تماس بگیرید.' : 'بعد از ارسال، پاسخ‌ها و پیوست‌ها این‌جا نمایش داده می‌شود.'}</p>
          </Card>
        ) : (
          <Card className="min-w-0 p-5 md:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">آخرین ارسال (ارسال {n(latest.number)})</h2>
              <span className="text-[13px] text-muted">{[latest.submittedBy?.fullName, dayTime(latest.submittedAt)].filter(Boolean).join(' · ')}</span>
            </div>
            {r.form ? <AnswersView definition={r.form.definition} answers={latest.answers} files={r.files} fileHref={fileHref} /> : <Alert tone="danger" title="فرم این گزارش در دسترس نیست">پاسخ‌ها بدون فرم نمایش داده نمی‌شوند.</Alert>}
            {r.editable && pending ? <ReviewForm r={r} s={pending} onDone={update} /> : null}
          </Card>
        )}
        {r.submissionsList.length > 1 || (latest?.review && r.submissionsList.length) ? (
          <Card className="min-w-0 overflow-hidden p-0">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-lg font-semibold">سابقه‌ی ارسال‌ها و بازخوردها</h2>
              <p className="text-sm text-muted">همه‌ی نسخه‌ها ثابت می‌مانند؛ جدیدترین بالا.</p>
            </div>
            <ReportHistory list={r.submissionsList} definition={r.form?.definition ?? null} files={r.files} fileHref={fileHref} />
          </Card>
        ) : null}
      </div>
      <Card className="order-first self-start p-5 xl:order-none">
        <dl className="space-y-3 text-[14.5px]">
          <Fact label="وضعیت"><ReportStatusBadge status={r.status} staff /></Fact>
          <Fact label="مهلت"><DueText dueOn={r.dueOn} overdue={r.overdue} /></Fact>
          <Fact label="دوره">{periodText(r)}</Fact>
          <Fact label="ارسال‌کننده">{REPORT_SUBMITTER_LABELS[r.submitter]}</Fact>
          {r.form ? <Fact label="فرم">{r.form.name} (نسخه‌ی {n(r.form.number)})</Fact> : null}
          <Fact label="شرکت">{r.companyName}</Fact>
        </dl>
      </Card>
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
