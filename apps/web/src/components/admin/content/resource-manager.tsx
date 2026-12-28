'use client';

import { CONTENT_STATUS_LABELS, CONTENT_STATUSES, RESOURCE_KIND_LABEL, RESOURCE_KINDS, resourceInputSchema, type AdminResource, type ContentStatus, type ResourceKind } from '@radar/contracts';
import { Alert, Badge, Button, Card, Dialog, Field, Input, Select, StatePanel, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, BookOpen, ExternalLink, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatNumber } from '@/lib/format';
import { ContentStatusBadge } from './bits';
import { useReorder } from './reorder';

type Draft = { title: string; summary: string; kind: ResourceKind; href: string; status: ContentStatus };
const blank: Draft = { title: '', summary: '', kind: 'guide', href: '', status: 'draft' };

/** Public resources (Resources & Content page): order, publish state and an edit dialog. Files arrive with the files module. */
export function ResourceManager({ initial, canManage }: { initial: AdminResource[]; canManage: boolean }) {
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<AdminResource | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const order = useReorder(items, setItems, '/admin/content/resources/order');

  function open(item: AdminResource | 'new') {
    setEditing(item);
    setDraft(item === 'new' ? blank : { title: item.title, summary: item.summary, kind: item.kind, href: item.href, status: item.status });
    setErrors({});
    setError(null);
  }

  async function save() {
    const parsed = resourceInputSchema.safeParse(draft);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
      setErrors(e);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (editing === 'new') {
        setItems([...items, await api<AdminResource>('/admin/content/resources', { method: 'POST', body: { resource: parsed.data } })]);
      } else if (editing) {
        const saved = await api<AdminResource>(`/admin/content/resources/${editing.id}`, { method: 'PUT', body: { resource: parsed.data, expectedUpdatedAt: editing.updatedAt } });
        setItems(items.map((i) => (i.id === saved.id ? saved : i)));
      }
      setEditing(null);
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.status === 409 ? 'این منبع در این فاصله ویرایش شده است. صفحه را دوباره باز کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{`${formatNumber(items.filter((i) => i.status === 'published').length)} منبع منتشرشده، به همین ترتیب در صفحه‌ی «منابع و محتوا».`}</p>
        {canManage ? <Button variant="accent" onClick={() => open('new')}><Plus aria-hidden /> منبع تازه</Button> : null}
      </div>
      {order.error ? <Alert tone="danger" title={order.error} /> : null}
      <Card className="p-0">
        {items.length ? (
          <ol className="divide-y divide-border" aria-label="منابع" aria-busy={order.busy}>
            {items.map((r, i) => (
              <li key={r.id} className="flex items-start gap-3 px-4 py-4 md:px-5">
                <span className="tabular mt-0.5 w-6 shrink-0 text-center text-sm text-muted">{formatNumber(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-text-strong">{r.title}</div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{r.summary}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <ContentStatusBadge status={r.status} />
                    <Badge tone="neutral">{RESOURCE_KIND_LABEL[r.kind]}</Badge>
                    <a href={r.href} target="_blank" rel="noreferrer" dir="ltr" className="inline-flex min-h-8 max-w-[260px] items-center gap-1 truncate text-xs text-link hover:underline">
                      <ExternalLink className="size-3 shrink-0" aria-hidden />
                      <span className="truncate">{r.href}</span>
                    </a>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                    <Button size="sm" variant="ghost" disabled={order.busy || i === 0} onClick={() => void order.move(i, -1)} aria-label={`بردن «${r.title}» به بالا`}><ArrowUp aria-hidden /></Button>
                    <Button size="sm" variant="ghost" disabled={order.busy || i === items.length - 1} onClick={() => void order.move(i, 1)} aria-label={`بردن «${r.title}» به پایین`}><ArrowDown aria-hidden /></Button>
                    <Button size="sm" variant="ghost" onClick={() => open(r)} aria-label={`ویرایش «${r.title}»`}><Pencil aria-hidden /></Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <StatePanel className="py-14" icon={<BookOpen aria-hidden />} title="هنوز منبعی نیست" description="راهنماها، مقاله‌ها و پیوندهای مفید برای شرکت‌های صادراتی را این‌جا اضافه کنید." />
        )}
      </Card>
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'منبع تازه' : 'ویرایش منبع'}
        className="w-[min(640px,calc(100vw-32px))]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>انصراف</Button>
            <Button variant="accent" loading={busy} onClick={save}>{editing === 'new' ? 'افزودن' : 'ذخیره'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field id="res-t" label="عنوان" required error={errors.title}>
            <Input id="res-t" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-invalid={!!errors.title || undefined} />
          </Field>
          <Field id="res-s" label="توضیح کوتاه" required error={errors.summary}>
            <Textarea id="res-s" rows={3} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} aria-invalid={!!errors.summary || undefined} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="res-k" label="نوع">
              <Select id="res-k" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ResourceKind })}>
                {RESOURCE_KINDS.map((k) => <option key={k} value={k}>{RESOURCE_KIND_LABEL[k]}</option>)}
              </Select>
            </Field>
            <Field id="res-st" label="وضعیت">
              <Select id="res-st" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as ContentStatus })}>
                {CONTENT_STATUSES.map((s) => <option key={s} value={s}>{CONTENT_STATUS_LABELS[s]}</option>)}
              </Select>
            </Field>
          </div>
          <Field id="res-h" label="پیوند" required error={errors.href} hint="مسیر داخلی مثل /news/... یا پیوند https://. بارگذاری فایل با بخش «فایل‌ها» می‌آید.">
            <Input id="res-h" dir="ltr" className="text-left" value={draft.href} onChange={(e) => setDraft({ ...draft, href: e.target.value })} aria-invalid={!!errors.href || undefined} />
          </Field>
          {error ? <Alert tone="danger" title={error} /> : null}
        </div>
      </Dialog>
    </div>
  );
}
