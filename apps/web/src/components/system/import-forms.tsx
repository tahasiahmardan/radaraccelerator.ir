'use client';

import { IMPORT_LIMITS, mappingProblems, type ImportJobView, type ImportTargetView } from '@radar/contracts';
import { Alert, Button, Dialog, Select } from '@radar/ui';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { importHref } from './paths';

/** Upload a CSV or Excel file for one import target; opens the new import at its mapping step. */
export function ImportUpload({ target }: { target: ImportTargetView }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(f: File | null) {
    setError(null);
    if (!f) return setFile(null);
    if (!/\.(csv|xlsx)$/i.test(f.name)) return setError('فقط فایل CSV یا اکسل (‎.xlsx‎).');
    if (f.size > IMPORT_LIMITS.bytes) return setError('فایل حداکثر ۲ مگابایت است.');
    setFile(f);
  }

  async function send() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const job = await apiUpload<ImportJobView>(`/admin/reports/imports?${new URLSearchParams({ target: target.key, name: file.name })}`, file);
      router.push(importHref(job.id));
    } catch (e) {
      setError((e as ClientApiError).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="accent" size="sm" onClick={() => { setOpen(true); setFile(null); setError(null); }}>
        <Upload aria-hidden className="size-4" />
        بارگذاری فایل
      </Button>
      {open ? (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title={`ورود ${target.label}`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>انصراف</Button>
              <Button variant="accent" onClick={send} loading={busy} disabled={!file}>ادامه: نگاشت ستون‌ها</Button>
            </>
          }
        >
          <div className="space-y-4">
            {error ? <Alert tone="danger" title="فایل پذیرفته نشد">{error}</Alert> : null}
            <p className="text-[14px] leading-7 text-muted">
              ردیف اول فایل باید عنوان ستون‌ها باشد. هر بار حداکثر {IMPORT_LIMITS.rows.toLocaleString('fa-IR')} ردیف و ۲ مگابایت. پیش از ورود، همه‌ی ردیف‌ها را در پیش‌نمایش می‌بینید و چیزی بدون تأیید شما ثبت نمی‌شود.
            </p>
            <input ref={input} id={`file-${target.key}`} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            {file ? (
              <div className="flex items-center gap-3 rounded-[12px] border border-border bg-surface-2/50 p-3">
                <FileSpreadsheet aria-hidden className="size-6 shrink-0 text-link" />
                <div className="min-w-0 flex-1">
                  <div dir="auto" className="truncate font-medium">{file.name}</div>
                  <div className="text-[13px] text-muted">{(file.size / 1024).toLocaleString('fa-IR', { maximumFractionDigits: 0 })} کیلوبایت</div>
                </div>
                <Button variant="ghost" size="icon" aria-label="برداشتن فایل" onClick={() => { setFile(null); if (input.current) input.current.value = ''; }}>
                  <X aria-hidden className="size-4" />
                </Button>
              </div>
            ) : (
              <label htmlFor={`file-${target.key}`} className="flex cursor-pointer flex-col items-center gap-2 rounded-[12px] border border-dashed border-border-strong px-4 py-8 text-center transition-colors hover:bg-surface-2/60 focus-within:ring-2 focus-within:ring-focus">
                <Upload aria-hidden className="size-6 text-link" />
                <span className="font-medium">انتخاب فایل CSV یا اکسل</span>
                <span className="text-[13px] text-muted">‎.csv‎ (UTF-8) یا ‎.xlsx‎</span>
              </label>
            )}
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

/** Column mapping: one select per field, with the first row's value beside it. */
export function ImportMapping({ job }: { job: ImportJobView }) {
  const router = useRouter();
  const [mapping, setMapping] = useState<Record<string, number | null>>(job.mapping);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const first = job.sample[0] ?? [];

  async function check() {
    const found = mappingProblems(job.fields, job.headers, mapping);
    setProblems(found);
    if (found.length) return;
    setBusy(true);
    try {
      await api(`/admin/reports/imports/${job.id}/mapping`, { method: 'PUT', body: { mapping, version: job.version } });
      router.refresh();
    } catch (e) {
      setProblems([(e as ClientApiError).message]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border rounded-[12px] border border-border">
        {job.fields.map((f) => {
          const i = mapping[f.key];
          return (
            <li key={f.key} className="grid grid-cols-1 gap-2 p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center">
              <div>
                <div className="font-medium text-text-strong">
                  {f.label}
                  {f.required ? <span className="ms-1 text-danger" aria-label="الزامی">*</span> : null}
                </div>
                {f.hint ? <div className="text-[13px] leading-6 text-muted">{f.hint}</div> : null}
              </div>
              <Select aria-label={`ستون فایل برای ${f.label}`} value={i === null || i === undefined ? '' : String(i)} onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value === '' ? null : Number(e.target.value) }))}>
                <option value="">{f.required ? 'انتخاب ستون…' : 'وارد نشود'}</option>
                {job.headers.map((h, k) => <option key={k} value={k}>{h}</option>)}
              </Select>
              <div className="min-w-0 text-[14px]">
                <span className="text-muted">نمونه: </span>
                <span dir="auto" className="break-words">{i !== null && i !== undefined ? first[i] || '—' : '—'}</span>
              </div>
            </li>
          );
        })}
      </ul>
      {problems.length ? (
        <Alert tone="danger" title="نگاشت کامل نیست">
          <ul className="list-disc space-y-0.5 ps-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="accent" onClick={check} loading={busy}>بررسی ردیف‌ها</Button>
        <CancelImport job={job} />
      </div>
    </div>
  );
}

/** Imports the ready rows after a last confirmation. */
export function ImportCommit({ job }: { job: ImportJobView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = job.counts.ok + job.counts.warning;
  async function commit() {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/reports/imports/${job.id}/commit`, { method: 'POST', body: { version: job.version } });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="accent" onClick={() => setOpen(true)} disabled={!job.canCommit}>ورود {ready.toLocaleString('fa-IR')} ردیف</Button>
      {open ? (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title="ورود داده"
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>انصراف</Button>
              <Button variant="accent" onClick={commit} loading={busy}>ورود {ready.toLocaleString('fa-IR')} ردیف</Button>
            </>
          }
        >
          <div className="space-y-3">
            {error ? <Alert tone="danger" title="انجام نشد">{error}</Alert> : null}
            <p className="leading-7">
              {ready.toLocaleString('fa-IR')} ردیف به «{job.targetLabel}» اضافه می‌شود؛ هر ردیف همان‌طور ثبت می‌شود که یکی‌یکی وارد شود و در تاریخچه‌ی فعالیت می‌آید.
              {job.counts.error + job.counts.duplicate ? ` ${(job.counts.error + job.counts.duplicate).toLocaleString('fa-IR')} ردیف خطادار یا تکراری وارد نمی‌شود.` : ''}
            </p>
            <p className="text-[14px] text-muted">ورود را نمی‌شود یک‌جا برگرداند؛ هر رکورد را بعداً از صفحه‌ی خودش می‌توانید ویرایش یا غیرفعال کنید.</p>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

export function CancelImport({ job }: { job: ImportJobView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function cancel() {
    setBusy(true);
    try {
      await api(`/admin/reports/imports/${job.id}/cancel`, { method: 'POST', body: { version: job.version } });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return <Button variant="ghost" onClick={cancel} loading={busy}>لغو ورود</Button>;
}
