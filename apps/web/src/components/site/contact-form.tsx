'use client';

import { CONTACT_TOPIC_LABELS, CONTACT_TOPICS, contactMessageSchema, type ContactTopic } from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Select, Textarea } from '@radar/ui';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

const EMPTY = { name: '', email: '', phone: '', topic: 'programs' as ContactTopic, message: '', website: '' };

/**
 * Public contact form (D-13). Messages land in the admin inbox under Website & Content.
 * The hidden "website" field is a honeypot; the server also limits messages per address.
 */
export function ContactForm() {
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof EMPTY, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit() {
    setError(null);
    const parsed = contactMessageSchema.safeParse(f);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
      setErrors(e);
      return;
    }
    setBusy(true);
    try {
      await api('/contact', { method: 'POST', body: f });
      setSent(true);
      setF(EMPTY);
    } catch (err) {
      const x = err as ClientApiError;
      if (x.fields) setErrors(x.fields);
      setError(x.status === 429 ? 'از این نشانی پیام‌های زیادی فرستاده شده است. کمی بعد دوباره تلاش کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center" role="status">
        <span className="site-icon grid size-12 place-items-center rounded-full bg-success-soft text-success"><CheckCircle2 className="size-6" aria-hidden /></span>
        <h3 className="text-lg font-semibold text-text-strong">پیام شما رسید</h3>
        <p className="max-w-md text-[15px] leading-7 text-muted">همکاران ما پیام را می‌خوانند و از راهی که گذاشته‌اید پاسخ می‌دهند.</p>
        <Button variant="secondary" onClick={() => setSent(false)}>فرستادن پیام دیگر</Button>
      </Card>
    );
  }

  return (
    <Card className="p-5 md:p-8">
      <form
        noValidate
        aria-label="فرم تماس"
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {error ? <Alert tone="danger" title="پیام فرستاده نشد">{error}</Alert> : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="c-name" label="نام و نام خانوادگی" error={errors.name}>
            <Input id="c-name" autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <Field id="c-topic" label="موضوع">
            <Select id="c-topic" value={f.topic} onChange={(e) => set('topic', e.target.value)}>
              {CONTACT_TOPICS.map((t) => <option key={t} value={t}>{CONTACT_TOPIC_LABELS[t]}</option>)}
            </Select>
          </Field>
          <Field id="c-email" label="ایمیل" error={errors.email} hint="ایمیل یا موبایل؛ یکی کافی است.">
            <Input id="c-email" type="email" dir="ltr" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field id="c-phone" label="شماره‌ی موبایل" error={errors.phone}>
            <Input id="c-phone" type="tel" dir="ltr" inputMode="tel" autoComplete="tel" placeholder={toPersianDigits('09123456789')} value={f.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
        </div>
        <Field id="c-message" label="پیام" error={errors.message} hint={`${toPersianDigits(String(f.message.trim().length))} از ${toPersianDigits('3000')} نویسه`}>
          <Textarea id="c-message" rows={6} value={f.message} onChange={(e) => set('message', e.target.value)} />
        </Field>
        <div aria-hidden className="absolute -start-[9999px] size-px overflow-hidden">
          <label htmlFor="c-website">وب‌سایت</label>
          <input id="c-website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-6 text-muted">اطلاعات تماس شما فقط برای پاسخ به همین پیام استفاده می‌شود.</p>
          <Button type="submit" variant="accent" loading={busy}>فرستادن پیام</Button>
        </div>
      </form>
    </Card>
  );
}
