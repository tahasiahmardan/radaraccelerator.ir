'use client';

import { TASK_SOURCE_LABELS, type CompanyTaskDetail, type CompanyTasksView, type FileMeta } from '@radar/contracts';
import { Alert, Badge, Button, Card, Field, StatTile, Textarea } from '@radar/ui';
import { ChevronLeft, ClipboardList, FileQuestion, Flag, Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { AttachmentPicker, companyFileHref, companyTaskHref, day, dayTime, DueText, n, PriorityText, SubmissionHistory, TaskBrief, TaskList, TaskStatusBadge } from './bits';

/** Company › «وظایف و گزارش‌دهی» (Company spec §13.4). */
export function CompanyTasks({ v }: { v: CompanyTasksView }) {
  if (v.state === 'admission') return <AdmissionWork v={v} />;
  const c = v.counts;
  return (
    <div className="space-y-6">
      {v.state === 'archived' ? <Alert tone="info" title="بایگانی، فقط مشاهده">برنامه‌ی شما به پایان رسیده است؛ وظایف و تحویل‌ها به‌عنوان سابقه نگه داشته می‌شوند.</Alert> : null}
      {c.revision ? <Alert tone="warning" title={`${n(c.revision)} وظیفه نیاز به اصلاح دارد`}>بازخورد کوچ را در صفحه‌ی هر وظیفه بخوانید و نسخه‌ی اصلاح‌شده را بفرستید.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="برای انجام" value={n(c.open + c.revision)} hint={c.revision ? `${n(c.revision)} مورد نیاز به اصلاح` : 'وظایفی که باید بفرستید'} />
        <StatTile label="از مهلت گذشته" value={n(c.overdue)} hint={c.overdue ? 'هرچه زودتر بفرستید' : 'هیچ موردی عقب نیست'} />
        <StatTile label="در انتظار بررسی" value={n(c.submitted)} hint="کوچ برنامه بررسی می‌کند" />
        <StatTile label="انجام‌شده" value={n(c.done)} hint={`از ${n(v.tasks.length - c.cancelled)} وظیفه`} />
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        <TaskList tasks={v.tasks} href={companyTaskHref} youId={v.youId} empty={{ title: 'هنوز وظیفه‌ای به شما محول نشده است', text: 'کوچ برنامه وظایف را با مهلت و شرح کار این‌جا می‌فرستد؛ برای هر وظیفه کارتان را با فایل‌ها ارسال می‌کنید.' }} />
      </Card>
    </div>
  );
}

/** Applicant (Level 2): admission requests and conditions, which stay in the admission workflow. */
function AdmissionWork({ v }: { v: CompanyTasksView }) {
  const open = v.admission.filter((a) => a.open).length;
  return (
    <div className="space-y-6">
      <Alert tone="info" title="شما در مرحله‌ی پذیرش هستید">وظایف شتاب‌دهی و گزارش‌های دوره‌ای بعد از پذیرش در برنامه این‌جا می‌آیند. فعلاً کارهای پذیرش شما در صفحه‌ی درخواست انجام می‌شود.</Alert>
      <Card className="min-w-0 overflow-hidden p-0">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-lg font-semibold">کارهای پذیرش</h2>
          <p className="text-sm text-muted">{v.admission.length ? (open ? `${n(open)} مورد منتظر شماست.` : 'همه‌ی موارد پاسخ داده شده‌اند.') : 'درخواست مدرک یا شرطی برای شما ثبت نشده است.'}</p>
        </div>
        {v.admission.length ? (
          <ul className="divide-y divide-border">
            {v.admission.map((a) => (
              <li key={`${a.kind}-${a.id}`}>
                <Link href={a.href} className="flex items-center gap-4 px-5 py-4 hover:bg-surface-2/60">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-surface-2 text-muted">{a.kind === 'request' ? <FileQuestion className="size-5" aria-hidden /> : <Flag className="size-5" aria-hidden />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 font-medium text-text-strong">{a.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                      <span>{a.kind === 'request' ? 'درخواست مدرک یا اطلاعات تکمیلی' : 'شرط پذیرش مشروط'}</span>
                      {a.at ? <span>· {day(a.at)}</span> : null}
                    </div>
                  </div>
                  <Badge tone={a.open ? 'warning' : 'neutral'} dot className="shrink-0">{a.status}</Badge>
                  <ChevronLeft className="size-5 shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-[14px] bg-primary-soft text-link"><ClipboardList className="size-6" aria-hidden /></span>
            <p className="mt-3 max-w-md text-sm leading-7 text-muted">اگر کارشناسان پذیرش مدرک یا اطلاعات تکمیلی بخواهند، این‌جا و در صفحه‌ی درخواست نمایش داده می‌شود.</p>
            <Link href="/workspace/company/application" className="mt-3 text-sm text-link hover:underline">پیگیری وضعیت درخواست</Link>
          </div>
        )}
      </Card>
    </div>
  );
}

/** Company › one task: what to do, the send form while it is open, and every earlier submission with feedback. */
export function CompanyTaskView({ t }: { t: CompanyTaskDetail }) {
  const router = useRouter();
  const revision = t.status === 'revision' ? t.submissionsList[0] : undefined;
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<FileMeta[]>(revision?.files ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  async function send() {
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      await api(`/workspace/company/tasks/${t.id}/submit`, { method: 'POST', body: { note, fileIds: files.map((f) => f.id) } });
      setNote('');
      router.refresh();
    } catch (e) {
      const err = e as ClientApiError;
      setError(err.message);
      setFieldError(err.fields?.note);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-6">
        {t.status === 'submitted' ? <Alert tone="info" title="ارسال شد">کار شما برای کوچ برنامه فرستاده شد. نتیجه‌ی بررسی و بازخورد همین‌جا نمایش داده می‌شود.</Alert> : null}
        {t.status === 'done' ? <Alert tone="success" title="این وظیفه انجام شد">{t.closedNote ?? 'کوچ برنامه کار شما را پذیرفت.'}</Alert> : null}
        {t.status === 'cancelled' ? <Alert tone="info" title="این وظیفه لغو شد">{t.closedNote}</Alert> : null}
        {revision?.review ? <Alert tone="warning" title="درخواست اصلاح از کوچ برنامه">{revision.review.feedback}</Alert> : null}
        <Card className="min-w-0 p-5 md:p-6">
          <h2 className="mb-3 text-lg font-semibold">شرح کار</h2>
          <TaskBrief description={t.description} deliverables={t.deliverables} resources={t.resources} fileHref={companyFileHref} />
        </Card>
        {t.canSubmit ? (
          <Card className="min-w-0 space-y-4 p-5 md:p-6">
            <div>
              <h2 className="text-lg font-semibold">{revision ? 'ارسال نسخه‌ی اصلاح‌شده' : 'ارسال کار'}</h2>
              <p className="text-sm text-muted">بعد از ارسال، تا بررسی کوچ تغییر نمی‌کند.</p>
            </div>
            {error ? <Alert tone="danger" title="ارسال نشد">{error}</Alert> : null}
            <Field id="task-note" label="توضیح شما" required error={fieldError} hint="چه کاری انجام دادید، نتیجه چه بود و کجا به کمک نیاز دارید.">
              <Textarea id="task-note" rows={5} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={!!fieldError || undefined} />
            </Field>
            <AttachmentPicker id="task-files" files={files} setFiles={setFiles} uploadUrl={`/workspace/company/tasks/${t.id}/files`} fileHref={companyFileHref} label="فایل‌ها و مدارک" />
            <div className="flex justify-end">
              <Button variant="accent" onClick={send} loading={busy} disabled={note.trim().length < 10}><Send className="size-4" aria-hidden /> ارسال برای کوچ</Button>
            </div>
          </Card>
        ) : null}
        <Card className="min-w-0 overflow-hidden p-0">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">سابقه‌ی ارسال‌ها</h2>
            <p className="text-sm text-muted">همه‌ی نسخه‌ها با بازخورد کوچ؛ جدیدترین بالا.</p>
          </div>
          <SubmissionHistory list={t.submissionsList} fileHref={companyFileHref} />
        </Card>
      </div>
      <Card className="order-first self-start p-5 xl:order-none">
        <dl className="space-y-3 text-[14.5px]">
          <Row label="وضعیت"><TaskStatusBadge status={t.status} /></Row>
          <Row label="مهلت"><DueText dueOn={t.dueOn} overdue={t.overdue} /></Row>
          <Row label="اولویت"><PriorityText p={t.priority} /></Row>
          <Row label="مسئول">{t.assignee ? t.assignee.fullName : 'کل شرکت'}</Row>
          <Row label="نوع">{TASK_SOURCE_LABELS[t.source]}</Row>
          <Row label="از طرف">{[t.createdBy?.fullName, dayTime(t.createdAt)].filter(Boolean).join(' · ')}</Row>
          <Row label="برنامه">{t.programTitle}</Row>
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
