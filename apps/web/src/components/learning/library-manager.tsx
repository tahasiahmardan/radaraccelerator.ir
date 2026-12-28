'use client';

import { LEARNING_LIMITS, LIBRARY_DOC_MAX_MB, VIDEO_MAX_MB, type LibraryResourceView, type LibraryView } from '@radar/contracts';
import { Alert, Badge, Button, Card, Dialog, Field, Input, Select, StatePanel, Switch, Textarea } from '@radar/ui';
import { Archive, Download, FolderOpen, LoaderCircle, Pencil, RefreshCw, Search, Upload } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate } from '@/lib/format';
import { fileLine, KindIcon, n } from './bits';
import { adminCourseHref, libraryFileHref } from './paths';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx,.mp4,.webm';
type KindFilter = 'all' | 'documents' | 'video';
type AvailFilter = 'all' | 'available' | 'hidden';

/** Admin › Programs & activities › educational library (Files spec §6–7, P-45). */
export function LibraryManager({ initial }: { initial: LibraryView }) {
  const [view, setView] = useState(initial);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [avail, setAvail] = useState<AvailFilter>('all');
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<LibraryResourceView | null>(null);
  const [archiving, setArchiving] = useState<LibraryResourceView | null>(null);
  const ro = !view.editable;

  const shown = useMemo(() => {
    const t = q.trim();
    return view.resources.filter(
      (r) =>
        (!t || r.title.includes(t) || (r.description ?? '').includes(t) || r.file.name.includes(t)) &&
        (!category || r.category === category) &&
        (kind === 'all' || (kind === 'video') === (r.file.kind === 'video')) &&
        (avail === 'all' || (avail === 'available') === r.available),
    );
  }, [view.resources, q, category, kind, avail]);
  const videos = view.resources.filter((r) => r.file.kind === 'video').length;
  const used = view.resources.filter((r) => r.usage.length).length;
  const filtered = q || category || kind !== 'all' || avail !== 'all';

  const done = (v: LibraryView, msg: string) => {
    setView(v);
    setNotice(msg);
  };

  return (
    <div className="space-y-5">
      {notice ? <Alert tone="success" title={notice} /> : null}
      {ro ? <Alert tone="info" title="فقط مشاهده">برای بارگذاری یا ویرایش منابع، دسترسی «مدیریت برنامه‌ها» لازم است.</Alert> : <UploadCard categories={view.categories} onDone={(v) => done(v, 'منبع به کتابخانه اضافه شد.')} />}

      <Card className="min-w-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 md:px-5">
          <div className="text-sm text-muted">
            {`${n(view.resources.length)} منبع · ${n(videos)} ویدئو · ${n(used)} منبع در دوره‌ها`}
          </div>
        </div>
        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-2 md:px-5 xl:grid-cols-4">
          <div className="relative min-w-0">
            <label htmlFor="lib-q" className="sr-only">جست‌وجو در کتابخانه</label>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input id="lib-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در عنوان، توضیح یا نام فایل" className="ps-9" />
          </div>
          <div>
            <label htmlFor="lib-cat" className="sr-only">فیلتر دسته</label>
            <Select id="lib-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">همه‌ی دسته‌ها</option>
              {view.categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor="lib-kind" className="sr-only">فیلتر نوع فایل</label>
            <Select id="lib-kind" value={kind} onChange={(e) => setKind(e.target.value as KindFilter)}>
              <option value="all">همه‌ی انواع</option>
              <option value="documents">سند و تصویر</option>
              <option value="video">ویدئو</option>
            </Select>
          </div>
          <div>
            <label htmlFor="lib-avail" className="sr-only">فیلتر وضعیت</label>
            <Select id="lib-avail" value={avail} onChange={(e) => setAvail(e.target.value as AvailFilter)}>
              <option value="all">همه‌ی وضعیت‌ها</option>
              <option value="available">در دسترس</option>
              <option value="hidden">پنهان از شرکت‌ها</option>
            </Select>
          </div>
        </div>
        {shown.length ? (
          <ul className="divide-y divide-border">
            {shown.map((r) => (
              <ResourceRow key={r.id} r={r} ro={ro} onEdit={() => setEditing(r)} onArchive={() => setArchiving(r)} onReplaced={(v) => done(v, `فایل «${r.title}» جایگزین شد. همه‌ی درس‌هایی که از آن استفاده می‌کنند فایل تازه را نشان می‌دهند.`)} />
            ))}
          </ul>
        ) : (
          <StatePanel
            icon={<FolderOpen aria-hidden />}
            title={filtered ? 'منبعی با این فیلترها پیدا نشد' : 'کتابخانه هنوز خالی است'}
            description={filtered ? 'فیلترها را تغییر دهید یا پاک کنید.' : 'سند، ارائه، صفحه‌گسترده، تصویر یا ویدئوی آموزشی را بارگذاری کنید تا در دوره‌ها از آن استفاده شود.'}
            action={filtered ? <Button variant="secondary" size="sm" onClick={() => { setQ(''); setCategory(''); setKind('all'); setAvail('all'); }}>پاک‌کردن فیلترها</Button> : undefined}
          />
        )}
      </Card>

      {editing ? <EditDialog r={editing} categories={view.categories} onClose={() => setEditing(null)} onDone={(v) => { setEditing(null); done(v, 'اطلاعات منبع ذخیره شد.'); }} /> : null}
      {archiving ? <ArchiveDialog r={archiving} onClose={() => setArchiving(null)} onDone={(v) => { setArchiving(null); done(v, `«${archiving.title}» از کتابخانه برداشته شد.`); }} /> : null}
    </div>
  );
}

function UploadCard({ categories, onDone }: { categories: string[]; onDone: (v: LibraryView) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload() {
    if (!file) return setError('فایلی انتخاب نشده است.');
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ name: file.name, title: title.trim(), category: category.trim() });
      const v = await apiUpload<LibraryView>(`/admin/learning/library?${qs}`, file);
      setFile(null);
      setTitle('');
      if (fileRef.current) fileRef.current.value = '';
      onDone(v);
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="min-w-0 p-5 md:p-6">
      <h2 className="text-lg font-semibold">بارگذاری منبع تازه</h2>
      <p className="mt-1 text-sm leading-7 text-muted">{`PDF، Word، Excel، PowerPoint و تصویر تا ${n(LIBRARY_DOC_MAX_MB)} مگابایت؛ ویدئوی MP4 یا WebM تا ${n(VIDEO_MAX_MB)} مگابایت. نوع فایل از محتوای آن بررسی می‌شود.`}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Field id="up-file" label="فایل" required error={error ?? undefined}>
          <input
            ref={fileRef}
            id="up-file"
            type="file"
            accept={ACCEPT}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              setError(null);
              if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, LEARNING_LIMITS.titleMax));
            }}
            className="block h-[var(--control-h)] w-full rounded-control border border-border bg-surface px-3 py-2.5 text-sm file:me-3 file:rounded-md file:border-0 file:bg-surface-2 file:px-3 file:py-1 file:text-sm"
          />
        </Field>
        <Field id="up-title" label="عنوان" hint="اگر خالی بماند نام فایل استفاده می‌شود.">
          <Input id="up-title" value={title} maxLength={LEARNING_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id="up-cat" label="دسته" hint="دسته‌ی موجود را انتخاب کنید یا دسته‌ی تازه بنویسید.">
          <Input id="up-cat" list="lib-categories" value={category} maxLength={LEARNING_LIMITS.categoryMax} onChange={(e) => setCategory(e.target.value)} placeholder="مثلاً اسناد صادرات" />
          <datalist id="lib-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="accent" onClick={upload} disabled={busy || !file} aria-busy={busy}>
          {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Upload aria-hidden />}
          {busy ? 'در حال بارگذاری…' : 'بارگذاری در کتابخانه'}
        </Button>
      </div>
    </Card>
  );
}

function ResourceRow({ r, ro, onEdit, onArchive, onReplaced }: { r: LibraryResourceView; ro: boolean; onEdit: () => void; onArchive: () => void; onReplaced: (v: LibraryView) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function replace(f: File) {
    setBusy(true);
    setError(null);
    try {
      onReplaced(await apiUpload<LibraryView>(`/admin/learning/library/${r.id}/file?${new URLSearchParams({ name: f.name })}`, f));
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  }
  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:px-5">
      <div className="flex min-w-0 flex-1 gap-3">
        <KindIcon kind={r.file.kind} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-text-strong">{r.title}</h3>
            <Badge tone="neutral">{r.category}</Badge>
            {r.available ? null : <Badge tone="warning" dot>پنهان از شرکت‌ها</Badge>}
          </div>
          {r.description ? <p className="mt-1 text-[14.5px] leading-7 text-text">{r.description}</p> : null}
          <p className="mt-1 text-[13px] text-muted">{`${r.file.name} · ${fileLine(r.file.kind, r.file.size)} · به‌روز در ${day(r.updatedAt)}`}</p>
          {r.usage.length ? (
            <details className="mt-2 text-[13.5px]">
              <summary className="cursor-pointer text-link">{`در ${n(r.usage.length)} درس استفاده شده`}</summary>
              <ul className="mt-1.5 space-y-1 ps-4">
                {r.usage.map((u) => (
                  <li key={u.lessonId}><Link href={adminCourseHref(u.courseId)} className="text-link hover:underline">{u.courseTitle}</Link>{` › ${u.lessonTitle}`}</li>
                ))}
              </ul>
            </details>
          ) : (
            <p className="mt-2 text-[13px] text-muted">هنوز در هیچ درسی استفاده نشده است.</p>
          )}
          {error ? <p role="alert" className="mt-2 text-[13px] text-danger">{error}</p> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 md:justify-end">
        <a href={libraryFileHref(r.id)} className="inline-flex h-10 items-center gap-1.5 rounded-control border border-border px-3 text-sm hover:bg-surface-2" aria-label={`دریافت ${r.title}`}>
          <Download className="size-4" aria-hidden /> دریافت
        </a>
        {ro ? null : (
          <>
            <Button variant="secondary" size="sm" onClick={onEdit} aria-label={`ویرایش ${r.title}`}><Pencil aria-hidden /> ویرایش</Button>
            <Button variant="secondary" size="sm" onClick={() => ref.current?.click()} disabled={busy} aria-label={`جایگزینی فایل ${r.title}`}>
              {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />} جایگزینی فایل
            </Button>
            <input ref={ref} type="file" accept={r.file.kind === 'video' ? '.mp4,.webm' : ACCEPT.replace(',.mp4,.webm', '')} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => e.target.files?.[0] && replace(e.target.files[0])} />
            <Button variant="ghost" size="sm" onClick={onArchive} aria-label={`برداشتن ${r.title} از کتابخانه`}><Archive aria-hidden /> برداشتن</Button>
          </>
        )}
      </div>
    </li>
  );
}

function EditDialog({ r, categories, onClose, onDone }: { r: LibraryResourceView; categories: string[]; onClose: () => void; onDone: (v: LibraryView) => void }) {
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description ?? '');
  const [category, setCategory] = useState(r.category);
  const [available, setAvailable] = useState(r.available);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      onDone(await api<LibraryView>(`/admin/learning/library/${r.id}`, { method: 'PUT', body: { title, description, category, available } }));
    } catch (e) {
      const err = e as ClientApiError;
      setErrors(err.fields ?? {});
      setError(err.fields ? null : err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title="ویرایش منبع"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>انصراف</Button>
          <Button variant="accent" onClick={save} disabled={busy} aria-busy={busy}>{busy ? 'در حال ذخیره…' : 'ذخیره'}</Button>
        </>
      }
    >
      <div className="mt-2 space-y-4 text-text">
        {error ? <Alert tone="danger" title={error} /> : null}
        <Field id="ed-title" label="عنوان" required error={errors.title}>
          <Input id="ed-title" value={title} maxLength={LEARNING_LIMITS.titleMax} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id="ed-cat" label="دسته" required error={errors.category}>
          <Input id="ed-cat" list="ed-categories" value={category} maxLength={LEARNING_LIMITS.categoryMax} onChange={(e) => setCategory(e.target.value)} />
          <datalist id="ed-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field id="ed-desc" label="توضیح" optional error={errors.description}>
          <Textarea id="ed-desc" rows={3} value={description} maxLength={LEARNING_LIMITS.descriptionMax} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Switch label="در دسترس شرکت‌ها و قابل انتخاب در درس‌ها" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
        {!available && r.usage.length ? <p className="text-[13px] text-warning">{`این منبع در ${n(r.usage.length)} درس استفاده شده؛ آن درس‌ها آن را «در دسترس نیست» نشان می‌دهند.`}</p> : null}
      </div>
    </Dialog>
  );
}

function ArchiveDialog({ r, onClose, onDone }: { r: LibraryResourceView; onClose: () => void; onDone: (v: LibraryView) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function archive() {
    setBusy(true);
    setError(null);
    try {
      onDone(await api<LibraryView>(`/admin/learning/library/${r.id}/archive`, { method: 'POST' }));
    } catch (e) {
      setError((e as ClientApiError).message);
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={`برداشتن «${r.title}» از کتابخانه؟`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>انصراف</Button>
          <Button variant="destructive" onClick={archive} disabled={busy} aria-busy={busy}>{busy ? 'در حال برداشتن…' : 'برداشتن از کتابخانه'}</Button>
        </>
      }
    >
      {error ? <span className="mb-2 block text-danger" role="alert">{error}</span> : null}
      {r.usage.length
        ? `این منبع در ${n(r.usage.length)} درس استفاده شده است. درس‌ها حذف نمی‌شوند و این منبع را «در دسترس نیست» نشان می‌دهند. فایل اصلی پاک نمی‌شود و در سوابق می‌ماند.`
        : 'منبع از فهرست کتابخانه برداشته می‌شود. فایل اصلی پاک نمی‌شود و در سوابق می‌ماند.'}
    </Dialog>
  );
}
