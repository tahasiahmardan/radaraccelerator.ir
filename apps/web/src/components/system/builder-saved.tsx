'use client';

import { REPORT_LIMITS, type ReportDefinition, type SavedReportRow } from '@radar/contracts';
import { Alert, Button, Dialog, Field, Input, Switch, Textarea } from '@radar/ui';
import { Save, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { builderHref } from './paths';

/**
 * Saves the report on screen: as a new saved report, or over the opened one when it is the admin's own
 * (version-checked, so two people never silently overwrite each other; P-63).
 */
export function SaveReport({ definition, saved }: { definition: ReportDefinition; saved: SavedReportRow | null }) {
  const router = useRouter();
  const own = saved?.mine ? saved : null;
  const [open, setOpen] = useState<'new' | 'update' | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  function show(mode: 'new' | 'update') {
    setName(mode === 'update' && own ? own.name : '');
    setDescription(mode === 'update' && own ? own.description : '');
    setShared(mode === 'update' && own ? own.shared : false);
    setError(null);
    setFields({});
    setOpen(mode);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const body = { name, description, shared, definition };
      const r = open === 'update' && own
        ? await api<{ id: string }>(`/admin/reports/saved/${own.id}`, { method: 'PUT', body: { ...body, version: own.version } })
        : await api<{ id: string }>('/admin/reports/saved', { method: 'POST', body });
      setOpen(null);
      router.replace(builderHref(definition, { saved: r.id }), { scroll: false });
      router.refresh();
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.message);
      setFields(x.fields ?? {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {own ? (
        <Button variant="secondary" onClick={() => show('update')}>
          <Save aria-hidden className="size-4" />
          ذخیره‌ی تغییرات
        </Button>
      ) : null}
      <Button variant={own ? 'ghost' : 'secondary'} onClick={() => show('new')}>
        {own ? null : <Save aria-hidden className="size-4" />}
        {own ? 'ذخیره به‌عنوان گزارش تازه' : 'ذخیره‌ی گزارش'}
      </Button>
      {open ? (
        <Dialog
          open
          onClose={() => setOpen(null)}
          title={open === 'update' ? 'ذخیره‌ی تغییرات گزارش' : 'ذخیره‌ی گزارش'}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(null)}>انصراف</Button>
              <Button variant="accent" onClick={submit} loading={busy} disabled={name.trim().length < 2}><Save className="size-4" aria-hidden /> ذخیره</Button>
            </>
          }
        >
          <div className="space-y-4">
            {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
            <Field id="report-name" label="نام گزارش" required error={fields.name}>
              <Input id="report-name" value={name} maxLength={REPORT_LIMITS.name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً شرکت‌های فعال برنامه" />
            </Field>
            <Field id="report-description" label="توضیح (اختیاری)" error={fields.description}>
              <Textarea id="report-description" rows={3} value={description} maxLength={400} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <div>
              <Switch label="اشتراک با مدیران دیگر" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              <p className="mt-1 text-[13.5px] leading-6 text-muted">مدیرانی که مجوز گزارش‌ها و مجوز این منبع داده را دارند، آن را در فهرست خود می‌بینند. فقط شما می‌توانید آن را تغییر دهید یا حذف کنید.</p>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

/** Deletes a saved report after a confirmation; the audit log keeps its definition. */
export function DeleteSavedReport({ report, compact }: { report: SavedReportRow; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/reports/saved/${report.id}`, { method: 'DELETE' });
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
      <Button variant="ghost" size={compact ? 'icon' : 'sm'} aria-label={`حذف گزارش ${report.name}`} onClick={() => setOpen(true)}>
        <Trash2 aria-hidden className="size-4" />
        {compact ? null : 'حذف'}
      </Button>
      {open ? (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title="حذف گزارش ذخیره‌شده"
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>انصراف</Button>
              <Button variant="destructive" onClick={remove} loading={busy}>حذف گزارش</Button>
            </>
          }
        >
          <div className="space-y-3">
            {error ? <Alert tone="danger" title="حذف نشد">{error}</Alert> : null}
            <p className="leading-7">«{report.name}» از فهرست گزارش‌ها حذف می‌شود{report.shared ? ' و مدیران دیگر هم دیگر آن را نمی‌بینند' : ''}. داده‌ها تغییری نمی‌کنند و تعریف گزارش در تاریخچه‌ی فعالیت می‌ماند.</p>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
