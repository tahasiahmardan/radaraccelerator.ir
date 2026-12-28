'use client';

import {
  ADMIN_TICKET_SORT_LABELS,
  ADMIN_TICKET_SORTS,
  SUPPORT_LIMITS,
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_STAFF_STATUSES,
  TICKET_STATUS_LABELS,
  type AdminTicketView,
  type FileMeta,
  type TicketCategoryView,
  type TicketStaffStatus,
} from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Select, Switch, Textarea } from '@radar/ui';
import { CheckCircle2, Lock, RotateCcw, Search, Send, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { AttachmentPicker } from '@/components/tasks/bits';
import { api, type ClientApiError } from '@/lib/client-api';
import { CannedPicker } from './desk-forms';

/** Admin › tickets: search plus priority, category, assignee and sort (the status tabs are plain links). */
export function TicketFilters({ categories, agents }: { categories: TicketCategoryView[]; agents: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [pending, start] = useTransition();
  const first = useRef(true);
  function push(next: Record<string, string>) {
    const sp = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    sp.delete('page');
    start(() => router.replace(sp.size ? `${pathname}?${sp}` : pathname, { scroll: false }));
  }
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => push({ q: q.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  return (
    <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_1fr]" aria-busy={pending}>
      <div className="relative sm:col-span-2 xl:col-span-1">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" aria-label="جست‌وجوی تیکت" placeholder="شماره‌ی تیکت، موضوع یا نام شرکت" value={q} onChange={(e) => setQ(e.target.value)} className="ps-9 pe-9 [&::-webkit-search-cancel-button]:hidden" />
        {q ? (
          <button type="button" onClick={() => setQ('')} className="absolute end-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-control text-muted hover:text-text" aria-label="پاک کردن جست‌وجو">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <Select aria-label="اولویت" value={params.get('priority') ?? ''} onChange={(e) => push({ priority: e.target.value })}>
        <option value="">همه‌ی اولویت‌ها</option>
        {TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{TICKET_PRIORITY_LABELS[p]}</option>)}
      </Select>
      <Select aria-label="دسته" value={params.get('category') ?? ''} onChange={(e) => push({ category: e.target.value })}>
        <option value="">همه‌ی دسته‌ها</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      <Select aria-label="کارشناس" value={params.get('assignee') ?? ''} onChange={(e) => push({ assignee: e.target.value })}>
        <option value="">همه‌ی کارشناسان</option>
        {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </Select>
      <Select aria-label="مرتب‌سازی" value={params.get('sort') ?? 'activity'} onChange={(e) => push({ sort: e.target.value === 'activity' ? '' : e.target.value })}>
        {ADMIN_TICKET_SORTS.map((s) => <option key={s} value={s}>مرتب: {ADMIN_TICKET_SORT_LABELS[s]}</option>)}
      </Select>
    </div>
  );
}

function useAction(ticketId: string) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  async function run(key: string, method: 'POST' | 'PUT', path: string, body: unknown, after?: () => void) {
    setBusy(key);
    setError(null);
    setFields({});
    try {
      await api(`/admin/support/tickets/${ticketId}${path}`, { method, body });
      after?.();
      router.refresh();
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.message);
      setFields(x.fields ?? {});
    } finally {
      setBusy(null);
    }
  }
  return { busy, error, fields, run };
}

/** Support's reply box: public answer or internal note, and the status the ticket takes afterwards. */
export function StaffReply({ t }: { t: AdminTicketView }) {
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [status, setStatus] = useState<TicketStaffStatus>('answered');
  const [files, setFiles] = useState<FileMeta[]>([]);
  const { busy, error, fields, run } = useAction(t.id);
  const send = () =>
    run('reply', 'POST', '/messages', { body, internal, status: internal ? undefined : status, fileIds: files.map((f) => f.id) }, () => {
      setBody('');
      setFiles([]);
    });
  return (
    <Card className={internal ? 'space-y-4 border-dashed border-warning/60 p-5 md:p-6' : 'space-y-4 p-5 md:p-6'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{internal ? 'یادداشت داخلی' : 'پاسخ به شرکت'}</h2>
        <Switch label="یادداشت داخلی (شرکت نمی‌بیند)" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
      </div>
      {error ? <Alert tone="danger" title="ارسال نشد">{error}</Alert> : null}
      {internal ? (
        <p className="flex items-center gap-1.5 text-sm text-warning"><Lock className="size-4" aria-hidden /> فقط کارشناسان پشتیبانی این یادداشت را می‌بینند؛ وضعیت تیکت تغییر نمی‌کند.</p>
      ) : null}
      {!internal && t.canned.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted">پاسخ آماده را درج کنید و پیش از ارسال تغییر دهید.</span>
          <CannedPicker items={t.canned} onPick={(text) => setBody((b) => (b.trim() ? `${b.trimEnd()}\n\n${text}` : text))} />
        </div>
      ) : null}
      <Field id="s-body" label={internal ? 'یادداشت' : 'پیام'} required error={fields.body}>
        <Textarea id="s-body" rows={5} value={body} maxLength={SUPPORT_LIMITS.bodyMax} onChange={(e) => setBody(e.target.value)} aria-invalid={!!fields.body || undefined} />
      </Field>
      <AttachmentPicker id="s-files" files={files} setFiles={setFiles} uploadUrl={`/admin/support/tickets/${t.id}/files`} fileHref={() => null} max={SUPPORT_LIMITS.filesMax} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {!internal ? (
          <Field id="s-status" label="وضعیت پس از ارسال" className="sm:w-60">
            <Select id="s-status" value={status} onChange={(e) => setStatus(e.target.value as TicketStaffStatus)}>
              {TICKET_STAFF_STATUSES.filter((s) => s !== 'open').map((s) => <option key={s} value={s}>{TICKET_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
        ) : <span />}
        <Button variant={!internal ? 'accent' : 'primary'} onClick={send} loading={busy === 'reply'} disabled={!!busy || body.trim().length < SUPPORT_LIMITS.bodyMin}>
          <Send className="size-4" aria-hidden /> {internal ? 'ثبت یادداشت' : 'ارسال پاسخ'}
        </Button>
      </div>
    </Card>
  );
}

/** Status, priority, category and assignee in one form; saved together with the version check. */
export function TicketControls({ t }: { t: AdminTicketView }) {
  const closed = t.status === 'closed';
  const [status, setStatus] = useState<string>(closed ? 'open' : t.status);
  const [priority, setPriority] = useState<string>(t.priority);
  const [categoryId, setCategoryId] = useState(t.category.id);
  const [assigneeId, setAssigneeId] = useState(t.assignee?.id ?? '');
  const { busy, error, run } = useAction(t.id);
  const diff: Record<string, unknown> = {};
  if (!closed && status !== t.status) diff.status = status;
  if (priority !== t.priority) diff.priority = priority;
  if (categoryId !== t.category.id) diff.categoryId = categoryId;
  if (assigneeId !== (t.assignee?.id ?? '')) diff.assigneeId = assigneeId || null;
  const dirty = Object.keys(diff).length > 0;
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-semibold text-text-strong">مدیریت تیکت</h2>
      {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
      {!closed ? (
        <Field id="c-status" label="وضعیت">
          <Select id="c-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {TICKET_STAFF_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_LABELS[s]}</option>)}
          </Select>
        </Field>
      ) : null}
      <Field id="c-priority" label="اولویت">
        <Select id="c-priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
          {TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{TICKET_PRIORITY_LABELS[p]}</option>)}
        </Select>
      </Field>
      <Field id="c-category" label="دسته">
        <Select id="c-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {t.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field id="c-assignee" label="کارشناس مسئول" hint={t.agents.length ? undefined : 'هیچ کاربری مجوز مدیریت پشتیبانی ندارد.'}>
        <Select id="c-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">بدون مسئول (صف عمومی)</option>
          {t.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>
      <Button className="w-full" variant="secondary" onClick={() => run('save', 'PUT', '', { ...diff, version: t.version })} loading={busy === 'save'} disabled={!dirty || !!busy}>ذخیره‌ی تغییرات</Button>
      <div className="border-t border-border pt-4">
        {closed ? (
          <Button className="w-full" variant="ghost" onClick={() => run('reopen', 'POST', '/reopen', { version: t.version })} loading={busy === 'reopen'} disabled={!!busy}>
            <RotateCcw className="size-4" aria-hidden /> بازکردن دوباره
          </Button>
        ) : (
          <Button className="w-full" variant="ghost" onClick={() => run('close', 'POST', '/close', { version: t.version })} loading={busy === 'close'} disabled={!!busy}>
            <CheckCircle2 className="size-4" aria-hidden /> بستن تیکت
          </Button>
        )}
      </div>
    </Card>
  );
}
