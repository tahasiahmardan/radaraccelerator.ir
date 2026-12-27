'use client';

import {
  COMPANY_DOC_KINDS,
  COMPANY_DOC_MAX_MB,
  COMPANY_DOCUMENT_SOURCE_LABELS,
  FILE_KIND_EXTENSIONS,
  FILE_KIND_LABELS,
  type CompanyDocument,
  type CompanyDocumentSource,
  type CompanyDocumentsView,
} from '@radar/contracts';
import { Alert, Badge, Button, Card, Dialog, StatePanel, cn } from '@radar/ui';
import { Download, FileSpreadsheet, FileText, Film, FolderOpen, ImageIcon, LoaderCircle, Presentation, Trash2, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { formatBytes, formatJalaliDate, toPersianDigits } from '@/lib/format';

const ICONS = { pdf: FileText, image: ImageIcon, word: FileText, excel: FileSpreadsheet, powerpoint: Presentation, video: Film } as const;
const TONE: Record<CompanyDocumentSource, 'neutral' | 'primary' | 'warning' | 'success'> = { company: 'neutral', application: 'primary', draft: 'warning', condition: 'success', task: 'primary', report: 'primary' };
const FILTERS: { key: 'all' | CompanyDocumentSource; label: string }[] = [
  { key: 'all', label: 'همه' },
  { key: 'company', label: 'مدارک شرکت' },
  { key: 'application', label: 'درخواست پذیرش' },
  { key: 'task', label: 'وظایف و گزارش‌ها' },
];
const href = (id: string) => `/api/workspace/company/files/${id}`;
const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });

/** Company documents (Company spec §13.2 E, P-36): one list, each file shown with the record it belongs to. */
export function DocumentsScreen({ initial }: { initial: CompanyDocumentsView }) {
  const [view, setView] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('all');
  const [busy, setBusy] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [removing, setRemoving] = useState<CompanyDocument | null>(null);
  const [working, setWorking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const refresh = async () => setView(await api<CompanyDocumentsView>('/workspace/company/documents'));

  const add = async (list: FileList | File[]) => {
    setProblem(null);
    setNotice(null);
    let added = 0;
    for (const file of Array.from(list)) {
      if (file.size > COMPANY_DOC_MAX_MB * 1024 * 1024) {
        setProblem(`«${file.name}» بیشتر از ${toPersianDigits(String(COMPANY_DOC_MAX_MB))} مگابایت است.`);
        continue;
      }
      setBusy((b) => [...b, file.name]);
      try {
        await apiUpload(`/workspace/company/documents?name=${encodeURIComponent(file.name)}`, file);
        added++;
      } catch (e) {
        setProblem(`«${file.name}»: ${(e as ClientApiError).message}`);
      } finally {
        setBusy((b) => b.filter((x) => x !== file.name));
      }
    }
    if (added) {
      await refresh().catch(() => null);
      setNotice(added === 1 ? 'مدرک بارگذاری شد.' : `${toPersianDigits(String(added))} مدرک بارگذاری شد.`);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setWorking(true);
    try {
      setView(await api<CompanyDocumentsView>(`/workspace/company/documents/${removing.id}`, { method: 'DELETE' }));
      setNotice(`«${removing.name}» حذف شد.`);
      setRemoving(null);
    } catch (e) {
      setProblem((e as ClientApiError).message);
      setRemoving(null);
    } finally {
      setWorking(false);
    }
  };

  const shown = view.documents.filter((d) => filter === 'all' || d.source === filter || (filter === 'application' && (d.source === 'draft' || d.source === 'condition')) || (filter === 'task' && d.source === 'report'));
  const count = (k: (typeof FILTERS)[number]['key']) => view.documents.filter((d) => k === 'all' || d.source === k || (k === 'application' && (d.source === 'draft' || d.source === 'condition')) || (k === 'task' && d.source === 'report')).length;
  const rules = `${COMPANY_DOC_KINDS.map((k) => FILE_KIND_LABELS[k].split(' ')[0]).join('، ')} · هر فایل تا ${toPersianDigits(String(COMPANY_DOC_MAX_MB))} مگابایت`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] lg:grid-rows-[auto_1fr]">
      <div className="min-w-0 lg:col-start-2 lg:row-start-1">
        {view.canUpload ? (
          <Card
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void add(e.dataTransfer.files);
            }}
            className={cn('border-2 border-dashed p-5 text-center transition-colors', over ? 'border-primary bg-primary-soft' : 'border-border-strong')}
          >
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-surface-2 text-muted"><Upload className="size-5" aria-hidden /></span>
            <h2 className="mt-3 font-semibold text-text-strong">افزودن مدرک شرکت</h2>
            <p className="mt-1 text-sm text-muted">فایل را این‌جا رها کنید یا انتخاب کنید.</p>
            <p className="mt-0.5 text-xs text-muted">{rules}</p>
            <input
              ref={input}
              id="company-doc-input"
              type="file"
              multiple
              className="sr-only"
              accept={COMPANY_DOC_KINDS.flatMap((k) => FILE_KIND_EXTENSIONS[k]).join(',')}
              onChange={(e) => {
                if (e.target.files?.length) void add(e.target.files);
                e.target.value = '';
              }}
            />
            <label htmlFor="company-doc-input" className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-control bg-primary px-5 text-sm font-semibold text-on-primary hover:brightness-95">
              <Upload className="size-4" aria-hidden />
              انتخاب فایل
            </label>
          </Card>
        ) : (
          <Alert tone="info" title="فقط مشاهده">برنامه‌ی شما به پایان رسیده است؛ مدارک برای مشاهده و دانلود باقی می‌مانند و مدرک تازه‌ای اضافه نمی‌شود.</Alert>
        )}
      </div>
      <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {notice ? <Alert tone="success" title={notice} /> : null}
        {problem ? <Alert tone="danger" title="کار انجام نشد">{problem}</Alert> : null}

        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <h2 className="text-lg font-semibold">مدارک</h2>
            <div role="group" aria-label="نمایش مدارک" className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors',
                    filter === f.key ? 'border-text-strong bg-text-strong text-surface' : 'border-border text-muted hover:bg-surface-2 hover:text-text-strong',
                  )}
                >
                  {f.label}
                  <span className="tabular text-xs opacity-80">{toPersianDigits(String(count(f.key)))}</span>
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 && busy.length === 0 ? (
            <StatePanel
              icon={<FolderOpen aria-hidden />}
              title={view.documents.length ? 'در این دسته مدرکی نیست' : 'هنوز مدرکی ندارید'}
              description={
                view.documents.length
                  ? 'دسته‌ی دیگری را انتخاب کنید.'
                  : view.canUpload
                    ? 'مدارک عمومی شرکت مثل اساسنامه، روزنامه‌ی رسمی یا کارت بازرگانی را این‌جا نگه دارید. فایل‌های فرم درخواست هم خودکار این‌جا دیده می‌شوند.'
                    : 'برای این شرکت مدرکی ثبت نشده است.'
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {busy.map((name) => (
                <li key={`busy-${name}`} className="flex items-center gap-3 px-5 py-4 text-muted" role="status">
                  <LoaderCircle className="size-5 animate-spin" aria-hidden />
                  <span className="min-w-0 flex-1 truncate" dir="auto">{name}</span>
                  <span className="text-xs">در حال بارگذاری…</span>
                </li>
              ))}
              {shown.map((d) => {
                const Icon = ICONS[d.kind];
                return (
                  <li key={d.id} className="flex items-start gap-2 px-4 py-4 sm:items-center sm:px-5">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
                      <div className="min-w-0 flex-1">
                        <a href={href(d.id)} className="block truncate font-medium text-text-strong hover:underline" dir="auto">{d.name}</a>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                          <Badge tone={TONE[d.source]}>{COMPANY_DOCUMENT_SOURCE_LABELS[d.source]}</Badge>
                          {d.record ? <Link href={d.record.href} className="text-link hover:underline">{d.record.label}</Link> : null}
                          <span>{formatBytes(d.size)}</span>
                          <span aria-hidden>·</span>
                          <span>{day(d.createdAt)}</span>
                          {d.uploadedBy ? <><span aria-hidden>·</span><span>{d.uploadedBy}</span></> : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-0.5">
                      <a href={href(d.id)} aria-label={`دانلود ${d.name}`} className="grid size-10 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-text-strong">
                        <Download className="size-4.5" aria-hidden />
                      </a>
                      {d.canDelete ? (
                        <button type="button" onClick={() => setRemoving(d)} aria-label={`حذف ${d.name}`} className="grid size-10 place-items-center rounded-control text-muted hover:bg-surface-2 hover:text-danger">
                          <Trash2 className="size-4.5" aria-hidden />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="min-w-0 lg:col-start-2 lg:row-start-2">
        <Card className="p-5 text-sm leading-7 text-muted">
          <h2 className="mb-1.5 font-semibold text-text-strong">درباره‌ی مدارک</h2>
          <ul className="list-disc space-y-1 ps-5">
            <li>همه‌ی اعضای تیم شرکت این مدارک را می‌بینند.</li>
            <li>فایل‌های فرم درخواست همراه همان درخواست نگه داشته می‌شوند؛ بعد از ارسال، تغییر یا حذف نمی‌شوند.</li>
            <li>هر مدرک عمومی را کسی که آن را بارگذاری کرده یا مدیر شرکت می‌تواند حذف کند.</li>
          </ul>
        </Card>
      </div>

      <Dialog
        open={!!removing}
        onClose={() => !working && setRemoving(null)}
        title="حذف مدرک"
        footer={
          <>
            <Button variant="ghost" disabled={working} onClick={() => setRemoving(null)}>انصراف</Button>
            <Button variant="destructive" loading={working} onClick={() => void remove()}>حذف مدرک</Button>
          </>
        }
      >
        <p>{removing ? `«${removing.name}» از فهرست مدارک شرکت برداشته می‌شود.` : ''}</p>
      </Dialog>
    </div>
  );
}
