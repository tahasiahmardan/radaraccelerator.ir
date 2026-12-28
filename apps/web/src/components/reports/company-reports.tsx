'use client';

import { applicationProgress, REPORT_SUBMITTER_LABELS, type AnswerValue, type Answers, type CompanyReportDetail, type CompanyReportsView, type FileMeta } from '@radar/contracts';
import { Alert, Button, Card, StatTile } from '@radar/ui';
import { Save, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { FormRenderer, type FileSupport } from '@/components/forms/form-renderer';
import { companyFileHref, companyReportHref } from '@/components/tasks/paths';
import { DueText, n } from '@/components/tasks/bits';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { AnswersView, periodText, ReportHistory, ReportList, ReportStatusBadge, UpcomingReports } from './bits';

/** Company › «وظایف و گزارش‌دهی» › periodic reports (Company spec §13.4 B). */
export function CompanyReports({ v }: { v: CompanyReportsView }) {
  const c = v.counts;
  return (
    <div className="space-y-6">
      {v.state === 'archived' ? <Alert tone="info" title="بایگانی، فقط مشاهده">برنامه‌ی شما به پایان رسیده است؛ گزارش‌ها و بازخوردها به‌عنوان سابقه نگه داشته می‌شوند.</Alert> : null}
      {c.revision ? <Alert tone="warning" title={`${n(c.revision)} گزارش نیاز به اصلاح دارد`}>بازخورد کوچ را در صفحه‌ی هر گزارش بخوانید، پاسخ‌ها را اصلاح کنید و دوباره بفرستید.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="برای ارسال" value={n(c.due + c.draft + c.revision)} hint={c.draft ? `${n(c.draft)} پیش‌نویس ذخیره شده` : 'گزارش‌هایی که باید بفرستید'} />
        <StatTile label="از مهلت گذشته" value={n(c.overdue)} hint={c.overdue ? 'هرچه زودتر بفرستید' : 'هیچ گزارشی عقب نیست'} />
        <StatTile label="در انتظار بررسی" value={n(c.submitted)} hint="کوچ برنامه بررسی می‌کند" />
        <StatTile label="تأییدشده" value={n(c.accepted)} hint={`از ${n(v.reports.length)} گزارش`} />
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        <ReportList reports={v.reports} href={companyReportHref} empty={{ title: 'گزارشی برای ارسال ندارید', text: 'گزارش‌های دوره‌ای را مدیر برنامه زمان‌بندی می‌کند؛ هر دوره که باز شود، فرم آن این‌جا می‌آید.' }} />
        <UpcomingReports items={v.upcoming} />
      </Card>
    </div>
  );
}

/** Company › one report: the form while it is the company's turn, the sent answers otherwise, and the history. */
export function CompanyReportView({ r }: { r: CompanyReportDetail }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(r.answers);
  const [files, setFiles] = useState<Record<string, FileMeta>>(r.files);
  const version = useRef(r.version);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const revision = r.status === 'revision' ? r.submissionsList[0] : undefined;
  const progress = r.form ? applicationProgress(r.form.definition, answers) : null;
  const key = `${r.activityId}~${r.dueOn}`;

  const change = (id: string, value: AnswerValue) => {
    setAnswers((a) => ({ ...a, [id]: value }));
    setDirty(true);
    setSaved(false);
    setErrors((e) => {
      const { [id]: _drop, ...rest } = e;
      return rest;
    });
  };
  async function call(kind: 'save' | 'send') {
    setBusy(kind);
    setError(null);
    try {
      const d = await api<CompanyReportDetail>(`/workspace/company/reports/${key}${kind === 'send' ? '/submit' : ''}`, { method: kind === 'send' ? 'POST' : 'PUT', body: { answers, version: version.current } });
      version.current = d.version;
      setDirty(false);
      setErrors({});
      if (kind === 'save') setSaved(true);
      else router.refresh();
    } catch (e) {
      const err = e as ClientApiError;
      setError(err.message);
      setErrors(err.fields ?? {});
      // A refused send still saved the draft; pick up its new version.
      if (kind === 'send' && err.status === 400 && err.fields) {
        const d = await api<CompanyReportDetail>(`/workspace/company/reports/${key}`).catch(() => null);
        if (d) version.current = d.version;
        setDirty(false);
      }
    } finally {
      setBusy(null);
    }
  }
  const support: FileSupport = {
    meta: files,
    href: companyFileHref,
    upload: r.canEdit
      ? async (fieldId, file) => {
          const meta = await apiUpload<FileMeta>(`/workspace/company/reports/${key}/files?field=${encodeURIComponent(fieldId)}&name=${encodeURIComponent(file.name)}`, file);
          setFiles((m) => ({ ...m, [meta.id]: meta }));
          return meta;
        }
      : undefined,
  };
  const latest = r.submissionsList[0];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-6">
        {r.status === 'submitted' ? <Alert tone="info" title="گزارش ارسال شد">گزارش برای کوچ برنامه فرستاده شد. نتیجه‌ی بررسی و بازخورد همین‌جا نمایش داده می‌شود.</Alert> : null}
        {r.status === 'accepted' ? <Alert tone="success" title="گزارش تأیید شد">{latest?.review?.feedback || 'کوچ برنامه این گزارش را تأیید نهایی کرد.'}</Alert> : null}
        {revision?.review ? <Alert tone="warning" title="درخواست اصلاح از کوچ برنامه">{revision.review.feedback}</Alert> : null}
        {r.lockedReason ? <Alert tone="info" title="فقط مشاهده">{r.lockedReason}</Alert> : null}
        {r.description ? (
          <Card className="min-w-0 p-5 md:p-6">
            <h2 className="mb-2 text-lg font-semibold">درباره‌ی این گزارش</h2>
            <p className="whitespace-pre-line break-words text-[15px] leading-8 text-text">{r.description}</p>
          </Card>
        ) : null}
        {r.canEdit && r.form ? (
          <Card className="min-w-0 space-y-5 p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{revision ? 'اصلاح و ارسال دوباره' : 'فرم گزارش'}</h2>
                <p className="text-sm text-muted">{revision ? 'پاسخ‌های ارسال قبلی آماده‌ی ویرایش است.' : 'می‌توانید پیش‌نویس را ذخیره کنید و بعداً ادامه دهید. بعد از ارسال، تا بررسی کوچ تغییر نمی‌کند.'}</p>
              </div>
              {progress ? <span className="text-sm text-muted tabular">{n(progress.percent)}٪ پرسش‌های لازم</span> : null}
            </div>
            {error ? <Alert tone="danger" title="انجام نشد">{error}</Alert> : null}
            {saved && !dirty ? <Alert tone="success" title="پیش‌نویس ذخیره شد">هر وقت آماده بود، گزارش را بفرستید.</Alert> : null}
            <FormRenderer definition={r.form.definition} answers={answers} onChange={change} errors={errors} idPrefix="rep" files={support} />
            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => call('save')} loading={busy === 'save'} disabled={!!busy || !dirty}><Save className="size-4" aria-hidden /> ذخیره‌ی پیش‌نویس</Button>
              <Button variant="accent" onClick={() => call('send')} loading={busy === 'send'} disabled={!!busy}><Send className="size-4" aria-hidden /> ارسال گزارش</Button>
            </div>
          </Card>
        ) : latest && r.form && (r.status === 'submitted' || r.status === 'accepted') ? (
          <Card className="min-w-0 p-5 md:p-6">
            <h2 className="mb-4 text-lg font-semibold">گزارش ارسال‌شده</h2>
            <AnswersView definition={r.form.definition} answers={latest.answers} files={r.files} fileHref={companyFileHref} />
          </Card>
        ) : !r.form ? (
          <Alert tone="danger" title="فرم گزارش در دسترس نیست">با مدیر برنامه تماس بگیرید.</Alert>
        ) : null}
        <Card className="min-w-0 overflow-hidden p-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">سابقه‌ی ارسال‌ها</h2>
            <p className="text-sm text-muted">همه‌ی نسخه‌ها با بازخورد کوچ؛ جدیدترین بالا.</p>
          </div>
          <ReportHistory list={r.submissionsList} definition={r.form?.definition ?? null} files={r.files} fileHref={companyFileHref} />
        </Card>
      </div>
      <Card className="order-first self-start p-5 xl:order-none">
        <dl className="space-y-3 text-[14.5px]">
          <Row label="وضعیت"><ReportStatusBadge status={r.status} /></Row>
          <Row label="مهلت"><DueText dueOn={r.dueOn} overdue={r.overdue} /></Row>
          <Row label="دوره">{periodText(r)}</Row>
          <Row label="ارسال‌کننده">{REPORT_SUBMITTER_LABELS[r.submitter]}</Row>
          {r.form ? <Row label="فرم">{r.form.name}</Row> : null}
          <Row label="برنامه">{r.programTitle}</Row>
        </dl>
      </Card>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-left text-text-strong">{children}</dd>
    </div>
  );
}

