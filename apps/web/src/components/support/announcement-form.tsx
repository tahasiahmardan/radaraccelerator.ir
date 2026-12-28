'use client';

import { ANNOUNCEMENT_LIMITS } from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Select, Textarea } from '@radar/ui';
import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatNumber } from '@/lib/format';

export function AnnouncementForm({ programs, all }: { programs: { id: string; title: string; participants: number }[]; all: number }) {
  const router = useRouter();
  const [programId, setProgramId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const reach = programId ? (programs.find((p) => p.id === programId)?.participants ?? 0) : all;
  const ready = title.trim().length >= ANNOUNCEMENT_LIMITS.titleMin && body.trim().length >= ANNOUNCEMENT_LIMITS.bodyMin && reach > 0;

  async function send() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api('/admin/announcements', { method: 'POST', body: { title, body, programId } });
      setTitle('');
      setBody('');
      setConfirm(false);
      setSent(true);
      router.refresh();
    } catch (e) {
      const x = e as ClientApiError;
      setError(x.message);
      setFields(x.fields ?? {});
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      {sent ? <Alert tone="success" title="اطلاعیه فرستاده شد">اعضای شرکت‌ها اعلان آن را می‌بینند.</Alert> : null}
      {error ? <Alert tone="danger" title="فرستاده نشد">{error}</Alert> : null}
      <Field id="an-program" label="گیرندگان" hint={reach ? `${formatNumber(reach)} شرکت در حال اجرای برنامه` : 'اکنون هیچ شرکتی در این برنامه شرکت نمی‌کند.'}>
        <Select id="an-program" value={programId} onChange={(e) => { setProgramId(e.target.value); setConfirm(false); }}>
          <option value="">شرکت‌های همه‌ی برنامه‌ها</option>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </Select>
      </Field>
      <Field id="an-title" label="عنوان" required error={fields.title}>
        <Input id="an-title" value={title} maxLength={ANNOUNCEMENT_LIMITS.titleMax} onChange={(e) => { setTitle(e.target.value); setSent(false); }} />
      </Field>
      <Field id="an-body" label="متن" required error={fields.body} hint="پس از فرستادن قابل ویرایش یا حذف نیست.">
        <Textarea id="an-body" rows={7} value={body} maxLength={ANNOUNCEMENT_LIMITS.bodyMax} onChange={(e) => { setBody(e.target.value); setSent(false); }} />
      </Field>
      {confirm ? (
        <div className="space-y-3 rounded-control border border-border p-4">
          <p className="text-sm">{`این اطلاعیه برای اعضای ${formatNumber(reach)} شرکت فرستاده می‌شود و پس از آن تغییر نمی‌کند.`}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="accent" onClick={send} loading={busy}><Send className="size-4" aria-hidden /> بفرست</Button>
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={busy}>انصراف</Button>
          </div>
        </div>
      ) : (
        <Button variant="accent" onClick={() => setConfirm(true)} disabled={!ready}><Send className="size-4" aria-hidden /> فرستادن اطلاعیه</Button>
      )}
    </Card>
  );
}
