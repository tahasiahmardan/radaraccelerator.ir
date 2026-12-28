'use client';

import type { FormTemplateDetail } from '@radar/contracts';
import { Button, Card } from '@radar/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { templateHref, TEMPLATES_BASE } from './bits';
import { checkInfo, InfoFields, type InfoErrors, type InfoValue } from './info-fields';

export function NewTemplateForm() {
  const router = useRouter();
  const [value, setValue] = useState<InfoValue>({ name: '', purpose: '', description: '' });
  const [errors, setErrors] = useState<InfoErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = checkInfo(value);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError(null);
    try {
      const t = await api<FormTemplateDetail>('/admin/templates', { method: 'POST', body: value });
      router.push(templateHref(t.id));
    } catch (err) {
      const x = err as ClientApiError;
      setErrors((x.fields ?? {}) as InfoErrors);
      setError(x.fields ? null : x.message);
      setBusy(false);
    }
  }

  return (
    <Card className="max-w-2xl p-5 md:p-7">
      <form onSubmit={submit} noValidate className="space-y-6">
        <InfoFields value={value} onChange={setValue} errors={errors} disabled={busy} />
        {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
        <div className="flex flex-wrap gap-2 border-t border-border pt-5">
          <Button variant="accent" type="submit" loading={busy}>ساخت و رفتن به فرم‌ساز</Button>
          <Link href={TEMPLATES_BASE} className="inline-flex min-h-11 items-center px-3 text-[15px] font-medium text-muted hover:text-text-strong">انصراف</Link>
        </div>
      </form>
    </Card>
  );
}
