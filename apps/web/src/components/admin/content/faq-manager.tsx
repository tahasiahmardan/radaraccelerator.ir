'use client';

import { faqInputSchema, type AdminFaqItem } from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, Dialog, Field, Input, StatePanel, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, CircleHelp, Home, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatNumber, toPersianDigits } from '@/lib/format';
import { useReorder } from './reorder';

type Draft = { question: string; answer: string; category: string; published: boolean; showOnHome: boolean };
const blank: Draft = { question: '', answer: '', category: '', published: true, showOnHome: false };

/** FAQ items: order (as on the site), publish state, home-page selection, and an edit dialog. */
export function FaqManager({ initial, canManage }: { initial: AdminFaqItem[]; canManage: boolean }) {
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<AdminFaqItem | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const order = useReorder(items, setItems, '/admin/content/faq/order');
  const categories = [...new Set(items.map((i) => i.category).filter((c): c is string => !!c))];

  function open(item: AdminFaqItem | 'new') {
    setEditing(item);
    setDraft(item === 'new' ? blank : { question: item.question, answer: item.answer, category: item.category ?? '', published: item.published, showOnHome: item.showOnHome });
    setErrors({});
    setError(null);
  }

  async function save() {
    const parsed = faqInputSchema.safeParse(draft);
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
        const created = await api<AdminFaqItem>('/admin/content/faq', { method: 'POST', body: { item: draft } });
        setItems([...items, created]);
      } else if (editing) {
        const saved = await api<AdminFaqItem>(`/admin/content/faq/${editing.id}`, { method: 'PUT', body: { item: draft, expectedUpdatedAt: editing.updatedAt } });
        setItems(items.map((i) => (i.id === saved.id ? saved : i)));
      }
      setEditing(null);
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.status === 409 ? 'این پرسش در این فاصله ویرایش شده است. صفحه را دوباره باز کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  const published = items.filter((i) => i.published).length;
  const onHome = items.filter((i) => i.published && i.showOnHome).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{`${formatNumber(published)} پرسش منتشرشده، ${formatNumber(onHome)} در صفحه‌ی خانه (حداکثر ۶ تای اول نشان داده می‌شود).`}</p>
        {canManage ? <Button variant="accent" onClick={() => open('new')}><Plus aria-hidden /> پرسش تازه</Button> : null}
      </div>
      {order.error ? <Alert tone="danger" title={order.error} /> : null}
      <Card className="p-0">
        {items.length ? (
          <ol className="divide-y divide-border" aria-label="سؤالات متداول" aria-busy={order.busy}>
            {items.map((f, i) => (
              <li key={f.id} className="flex items-start gap-3 px-4 py-4 md:px-5">
                <span className="tabular mt-0.5 w-6 shrink-0 text-center text-sm text-muted">{formatNumber(i + 1)}</span>
                <div className="min-w-0 flex-1">
                  <div className={f.published ? 'font-medium text-text-strong' : 'font-medium text-muted'}>{f.question}</div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{f.answer}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {f.published ? <Badge dot tone="success">منتشرشده</Badge> : <Badge dot tone="neutral">پنهان</Badge>}
                    {f.published && f.showOnHome ? <Badge tone="primary"><Home className="size-3" aria-hidden /> صفحه‌ی خانه</Badge> : null}
                    {f.category ? <Badge tone="neutral">{f.category}</Badge> : null}
                  </div>
                </div>
                {canManage ? (
                  <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                    <Button size="sm" variant="ghost" disabled={order.busy || i === 0} onClick={() => void order.move(i, -1)} aria-label={`بردن «${f.question}» به بالا`}><ArrowUp aria-hidden /></Button>
                    <Button size="sm" variant="ghost" disabled={order.busy || i === items.length - 1} onClick={() => void order.move(i, 1)} aria-label={`بردن «${f.question}» به پایین`}><ArrowDown aria-hidden /></Button>
                    <Button size="sm" variant="ghost" onClick={() => open(f)} aria-label={`ویرایش «${f.question}»`}><Pencil aria-hidden /></Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <StatePanel className="py-14" icon={<CircleHelp aria-hidden />} title="هنوز پرسشی نیست" description="پرسش‌های رایج شرکت‌ها را این‌جا بنویسید تا در صفحه‌ی سؤالات متداول نشان داده شوند." />
        )}
      </Card>
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'پرسش تازه' : 'ویرایش پرسش'}
        className="w-[min(640px,calc(100vw-32px))]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>انصراف</Button>
            <Button variant="accent" loading={busy} onClick={save}>{editing === 'new' ? 'افزودن' : 'ذخیره'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field id="faq-q" label="پرسش" required error={errors.question}>
            <Input id="faq-q" value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} aria-invalid={!!errors.question || undefined} />
          </Field>
          <Field id="faq-a" label="پاسخ" required error={errors.answer} hint={`${toPersianDigits(String(draft.answer.length))} از ۲۰۰۰ نویسه.`}>
            <Textarea id="faq-a" rows={5} value={draft.answer} onChange={(e) => setDraft({ ...draft, answer: e.target.value })} aria-invalid={!!errors.answer || undefined} />
          </Field>
          <Field id="faq-c" label="دسته" optional error={errors.category} hint="سؤالات هم‌دسته در صفحه‌ی سؤالات زیر یک عنوان می‌آیند.">
            <Input id="faq-c" list="faq-categories" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
            <datalist id="faq-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <div className="flex flex-wrap gap-x-6">
            <Checkbox label="منتشر شود" checked={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} />
            <Checkbox label="در صفحه‌ی خانه هم" checked={draft.showOnHome} disabled={!draft.published} onChange={(e) => setDraft({ ...draft, showOnHome: e.target.checked })} />
          </div>
          {error ? <Alert tone="danger" title={error} /> : null}
        </div>
      </Dialog>
    </div>
  );
}
