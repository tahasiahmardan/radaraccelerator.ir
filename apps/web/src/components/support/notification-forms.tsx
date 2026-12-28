'use client';

import { NOTIFICATION_CHANNEL_LABELS, type NotificationSettingsView, type NotificationSettingView } from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, cn, Dialog, Field, Input, Switch, Textarea } from '@radar/ui';
import { Pencil, RotateCcw, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, formatNumber } from '@/lib/format';

/** A made-up name per kind of record, only for the preview. */
const SAMPLES: Record<string, string> = { task: 'تحلیل بازار هدف', report: 'گزارش فصل اول', event: 'جلسه‌ی ماهانه‌ی کوچینگ', info_request: 'دوره‌ی شتاب‌دهی صادرات', admission: 'دوره‌ی شتاب‌دهی صادرات', ticket: 'دسترسی به دوره', order: 'ORD-000123', refund: 'ORD-000123' };
const sampleOf = (type: string) => SAMPLES[type.split('.')[0] ?? ''] ?? 'نمونه';
const fill = (text: string, type: string) => text.replaceAll('{subject}', sampleOf(type));

/** Admin › Support › Notifications: one card per event, grouped (Admin §9.2; 7.4b, P-70). */
export function NotificationSettings({ v }: { v: NotificationSettingsView }) {
  const [editing, setEditing] = useState<NotificationSettingView | null>(null);
  const groups = [...new Set(v.items.map((i) => i.group))];
  return (
    <div className="space-y-6">
      {!v.canManage ? <Alert tone="info" title="فقط مشاهده">برای تغییر متن و کانال اعلان‌ها مجوز «پشتیبانی و ارتباطات — مدیریت» لازم است.</Alert> : null}
      {groups.map((g) => (
        <section key={g} className="space-y-3" aria-labelledby={`ng-${g}`}>
          <h2 id={`ng-${g}`} className="text-lg font-semibold">{g}</h2>
          <ul className="grid gap-4 lg:grid-cols-2">
            {v.items.filter((i) => i.group === g).map((i) => (
              <li key={i.type}>
                <Card className={cn('flex h-full flex-col gap-3 p-5', !i.enabled && 'opacity-75')}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-text-strong">{i.trigger}</h3>
                      <div className="mt-0.5 text-[13px] text-muted">{`گیرنده: ${i.who}`}</div>
                    </div>
                    <Badge tone={i.enabled ? 'success' : 'neutral'} dot className="shrink-0">{i.enabled ? 'فعال' : 'خاموش'}</Badge>
                  </div>
                  <div className="rounded-control bg-surface-2 px-4 py-3">
                    <div className="text-sm font-semibold text-text-strong">{fill(i.title, i.type)}</div>
                    <p className="mt-0.5 text-[13.5px] leading-6 text-muted">{fill(i.body, i.type)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="primary">درون‌برنامه</Badge>
                    {i.sms ? <Badge tone={v.channels.sms.live ? 'primary' : 'warning'}>{v.channels.sms.live ? 'پیامک' : 'پیامک (سرویس وصل نیست)'}</Badge> : null}
                    {i.email ? <Badge tone={v.channels.email.live ? 'primary' : 'warning'}>{v.channels.email.live ? 'ایمیل' : 'ایمیل (سرویس وصل نیست)'}</Badge> : null}
                    {!i.isDefault ? <Badge tone="neutral">متن ویرایش‌شده</Badge> : null}
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-[13px] text-muted">
                    <span>{`${formatNumber(i.sent30)} اعلان در ۳۰ روز گذشته${i.updatedAt ? ` · ${i.updatedBy} · ${formatJalaliDate(new Date(i.updatedAt), { day: 'numeric', month: 'long' })}` : ''}`}</span>
                    {v.canManage ? (
                      <Button variant="ghost" size="sm" onClick={() => setEditing(i)} aria-label={`ویرایش اعلان «${i.trigger}»`}><Pencil className="size-4" aria-hidden /> ویرایش</Button>
                    ) : null}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {editing ? <SettingDialog key={editing.type} item={editing} channels={v.channels} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function SettingDialog({ item, channels, onClose }: { item: NotificationSettingView; channels: NotificationSettingsView['channels']; onClose: () => void }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(item.enabled);
  const [title, setTitle] = useState(item.title);
  const [body, setBody] = useState(item.body);
  const [sms, setSms] = useState(item.sms);
  const [email, setEmail] = useState(item.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const off = (['sms', 'email'] as const).filter((c) => !channels[c].live);

  async function submit() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api(`/admin/notifications/settings/${item.type}`, { method: 'PUT', body: { enabled, title, body, sms, email, version: item.version } });
      router.refresh();
      onClose();
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.message);
      setFields(x.fields ?? {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`اعلان «${item.trigger}»`}
      className="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>انصراف</Button>
          <Button variant="accent" onClick={submit} loading={busy} disabled={title.trim().length < 3 || body.trim().length < 10}><Save className="size-4" aria-hidden /> ذخیره</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="danger" title="ذخیره نشد">{error}</Alert> : null}
        <Switch label="این اعلان فرستاده شود" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <Field id="ns-title" label="عنوان" required error={fields.title}>
          <Input id="ns-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field id="ns-body" label="متن" required error={fields.body} hint="عبارت {subject} هنگام ارسال جای نام مورد می‌نشیند؛ مثلاً عنوان وظیفه، موضوع تیکت یا نام برنامه.">
          <Textarea id="ns-body" rows={3} value={body} maxLength={300} onChange={(e) => setBody(e.target.value)} />
        </Field>
        {title !== item.defaults.title || body !== item.defaults.body ? (
          <Button variant="ghost" size="sm" onClick={() => { setTitle(item.defaults.title); setBody(item.defaults.body); }}>
            <RotateCcw className="size-4" aria-hidden /> متن پیش‌فرض
          </Button>
        ) : null}
        <div className="rounded-control border border-border px-4 py-3" aria-live="polite">
          <div className="text-[12.5px] text-muted">پیش‌نمایش</div>
          <div className="mt-1 text-sm font-semibold text-text-strong">{fill(title, item.type) || '—'}</div>
          <p className="mt-0.5 text-[13.5px] leading-6 text-muted">{fill(body, item.type) || '—'}</p>
        </div>
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-medium">کانال‌های دیگر</legend>
          <p className="text-[13px] text-muted">اعلان درون‌برنامه همیشه فرستاده می‌شود.</p>
          <div className="flex flex-col items-start">
            <Checkbox label="پیامک هم فرستاده شود" checked={sms} onChange={(e) => setSms(e.target.checked)} />
            <Checkbox label="ایمیل هم فرستاده شود" checked={email} onChange={(e) => setEmail(e.target.checked)} />
          </div>
          {off.length ? <p className="text-[13px] text-muted">{`سرویس ${off.map((c) => NOTIFICATION_CHANNEL_LABELS[c]).join(' و ')} هنوز وصل نشده است؛ تا وصل شدن، این نسخه‌ها فرستاده نمی‌شوند و در سابقه‌ی ارسال «فرستاده نشد» ثبت می‌شوند.`}</p> : null}
        </fieldset>
        <p className="text-[13px] text-muted">تغییر فقط روی اعلان‌های تازه اثر دارد؛ اعلان‌هایی که قبلاً فرستاده شده‌اند همان متن خود را نگه می‌دارند.</p>
      </div>
    </Dialog>
  );
}
