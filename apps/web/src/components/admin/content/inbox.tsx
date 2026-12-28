'use client';

import { CONTACT_TOPIC_LABELS, MESSAGE_STATUS_LABELS, MESSAGE_STATUSES, type AdminMessage, type AdminMessagePage, type MessageStatus } from '@radar/contracts';
import { Alert, Avatar, Button, Card, Field, Select, Skeleton, StatePanel, Textarea, cn } from '@radar/ui';
import { ArrowRight, Inbox as InboxIcon, Mail, Phone, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDateTime, formatNumber, formatSince, toPersianDigits } from '@/lib/format';
import { MessageStatusBadge } from './bits';

const phone = (m: string) => toPersianDigits(`${m.slice(0, 4)} ${m.slice(4, 7)} ${m.slice(7)}`);

/**
 * The contact-form inbox (D-13): list and reading pane side by side on wide screens, one at a time
 * on phones. Opening a message marks it read; status and an internal note record what was done.
 */
export function Inbox({ data, canManage, filtered, prev, next }: { data: AdminMessagePage; canManage: boolean; filtered: boolean; prev: string | null; next: string | null }) {
  const router = useRouter();
  const [rows, setRows] = useState(data.items);
  const [open, setOpen] = useState<AdminMessage | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [status, setStatus] = useState<MessageStatus>('read');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function select(id: string) {
    setLoading(id);
    setError(null);
    setSaved(false);
    try {
      const m = await api<AdminMessage>(`/admin/content/messages/${id}/open`, { method: 'POST' });
      setOpen(m);
      setStatus(m.status);
      setNote(m.note ?? '');
      setRows((r) => r.map((x) => (x.id === id ? { ...x, status: m.status } : x)));
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally {
      setLoading(null);
    }
  }

  async function save() {
    if (!open) return;
    setBusy(true);
    setError(null);
    try {
      const m = await api<AdminMessage>(`/admin/content/messages/${open.id}`, { method: 'PUT', body: { status, note, expectedUpdatedAt: open.updatedAt } });
      setOpen(m);
      setRows((r) => r.map((x) => (x.id === m.id ? { ...x, status: m.status } : x)));
      setSaved(true);
      router.refresh();
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.status === 409 ? 'این پیام در این فاصله تغییر کرده است. دوباره بازش کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  if (!rows.length) {
    return (
      <Card className="p-0">
        <StatePanel
          className="py-16"
          icon={filtered ? <SearchX aria-hidden /> : <InboxIcon aria-hidden />}
          title={filtered ? 'پیامی با این مشخصات نیست' : 'پیام تازه‌ای نیست'}
          description={filtered ? 'فیلتر یا جست‌وجو را تغییر دهید.' : 'پیام‌های فرم «تماس با ما» این‌جا می‌آیند.'}
        />
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <Card className={cn('min-w-0 overflow-hidden p-0', open && 'hidden lg:block')}>
        <ul className="divide-y divide-border" aria-label="پیام‌ها">
          {rows.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => void select(m.id)}
                aria-current={open?.id === m.id ? 'true' : undefined}
                className={cn('flex w-full items-start gap-3 px-4 py-3.5 text-start transition-colors hover:bg-surface-2/60', open?.id === m.id && 'bg-primary-soft hover:bg-primary-soft')}
              >
                <span className="relative">
                  <Avatar name={m.name} size={36} />
                  {m.status === 'new' ? <span className="absolute -top-0.5 -start-0.5 size-2.5 rounded-full bg-accent ring-2 ring-surface" aria-label="تازه" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={cn('truncate', m.status === 'new' ? 'font-semibold text-text-strong' : 'font-medium text-text')}>{m.name}</span>
                    <span className="shrink-0 text-xs text-muted">{formatSince(new Date(m.createdAt))}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">{CONTACT_TOPIC_LABELS[m.topic]}</span>
                  <span className="mt-1 line-clamp-2 block text-sm text-muted">{m.preview}</span>
                </span>
                {loading === m.id ? <span className="sr-only">در حال باز کردن</span> : null}
              </button>
            </li>
          ))}
        </ul>
        {prev || next ? (
          <nav aria-label="صفحه‌بندی" className="flex items-center justify-between gap-2 border-t border-border px-3 py-3 text-sm text-muted">
            <span>{`صفحه‌ی ${formatNumber(data.page)}`}</span>
            <div className="flex gap-2">
              {prev ? <Link href={prev} className="min-h-10 rounded-control border border-border px-3 leading-10">قبلی</Link> : null}
              {next ? <Link href={next} className="min-h-10 rounded-control border border-border px-3 leading-10">بعدی</Link> : null}
            </div>
          </nav>
        ) : null}
      </Card>

      <Card className={cn('min-w-0 p-5 md:p-6', !open && 'hidden lg:block')} aria-live="polite">
        {loading && !open ? (
          <div className="space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-28 w-full" /></div>
        ) : open ? (
          <article aria-labelledby="msg-title">
            <Button type="button" variant="ghost" size="sm" className="-ms-2 mb-3 lg:hidden" onClick={() => setOpen(null)}>
              <ArrowRight aria-hidden /> همه‌ی پیام‌ها
            </Button>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={open.name} size={44} />
                <div className="min-w-0">
                  <h2 id="msg-title" className="truncate text-lg font-semibold">{open.name}</h2>
                  <div className="text-sm text-muted">{`${CONTACT_TOPIC_LABELS[open.topic]} · ${formatJalaliDateTime(new Date(open.createdAt))}`}</div>
                </div>
              </div>
              <MessageStatusBadge status={open.status} />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {open.email ? (
                <a href={`mailto:${open.email}`} dir="ltr" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-3 text-sm text-link hover:border-border-strong">
                  <Mail className="size-4" aria-hidden /> {open.email}
                </a>
              ) : null}
              {open.phone ? (
                <a href={`tel:${open.phone}`} dir="ltr" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-3 text-sm text-link hover:border-border-strong">
                  <Phone className="size-4" aria-hidden /> {phone(open.phone)}
                </a>
              ) : null}
            </div>
            <p className="mt-5 whitespace-pre-line rounded-control bg-surface-2/50 p-4 text-[15px] leading-8 text-text-strong">{open.message}</p>
            <div className="mt-6 space-y-4 border-t border-border pt-5">
              <div className="grid gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
                <Field id="msg-status" label="وضعیت">
                  <Select id="msg-status" value={status} disabled={!canManage} onChange={(e) => { setStatus(e.target.value as MessageStatus); setSaved(false); }}>
                    {MESSAGE_STATUSES.map((s) => <option key={s} value={s}>{MESSAGE_STATUS_LABELS[s]}</option>)}
                  </Select>
                </Field>
                <Field id="msg-note" label="یادداشت داخلی" optional hint="فقط مدیران می‌بینند؛ برای فرستنده فرستاده نمی‌شود.">
                  <Textarea id="msg-note" rows={3} value={note} disabled={!canManage} onChange={(e) => { setNote(e.target.value); setSaved(false); }} />
                </Field>
              </div>
              {open.handledBy ? <p className="text-xs text-muted">{`آخرین تغییر: ${open.handledBy.fullName}، ${open.handledAt ? formatSince(new Date(open.handledAt)) : ''}`}</p> : null}
              {error ? <Alert tone="danger" title={error} /> : null}
              {canManage ? (
                <div className="flex items-center justify-end gap-3">
                  {saved ? <span role="status" className="text-sm text-success">ذخیره شد.</span> : null}
                  <Button variant="accent" loading={busy} disabled={status === open.status && note === (open.note ?? '')} onClick={save}>ذخیره</Button>
                </div>
              ) : null}
            </div>
          </article>
        ) : (
          <StatePanel className="py-16" icon={<Mail aria-hidden />} title="پیامی را انتخاب کنید" description="متن پیام، راه تماس با فرستنده و یادداشت‌های داخلی این‌جا دیده می‌شود." />
        )}
        {error && !open ? <Alert tone="danger" className="mt-4" title={error} /> : null}
      </Card>
    </div>
  );
}
