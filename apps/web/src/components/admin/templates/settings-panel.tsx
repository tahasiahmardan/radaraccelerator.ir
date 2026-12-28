'use client';

import type { FormTemplateDetail } from '@radar/contracts';
import { Button, Card, Dialog } from '@radar/ui';
import { Archive, ArchiveRestore, Copy } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { templateHref } from './bits';
import { checkInfo, InfoFields, type InfoErrors, type InfoValue } from './info-fields';

export function SettingsPanel({
  template: t,
  canManage,
  onSaved,
  beforeChange,
  updatedAt,
}: {
  template: FormTemplateDetail;
  canManage: boolean;
  onSaved: (t: FormTemplateDetail) => void;
  beforeChange: () => Promise<boolean>;
  updatedAt: () => string;
}) {
  const router = useRouter();
  const initial: InfoValue = { name: t.name, purpose: t.purpose, description: t.description ?? '' };
  const [value, setValue] = useState<InfoValue>(initial);
  const [errors, setErrors] = useState<InfoErrors>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<'info' | 'copy' | 'status' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const editable = canManage && t.status === 'active';
  const dirty = JSON.stringify(value) !== JSON.stringify(initial);

  async function run<T>(kind: 'info' | 'copy' | 'status', fn: () => Promise<T>): Promise<T | null> {
    setBusy(kind);
    setMessage(null);
    try {
      return await fn();
    } catch (e) {
      const x = e as ClientApiError;
      if (x.fields) setErrors(x.fields as InfoErrors);
      setMessage({ ok: false, text: x.message });
      return null;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card className="min-w-0 p-5 md:p-7">
        <h2 className="mb-5 text-lg font-semibold">مشخصات قالب</h2>
        <form
          noValidate
          className="space-y-6"
          onSubmit={async (e) => {
            e.preventDefault();
            const errs = checkInfo(value);
            setErrors(errs);
            if (Object.keys(errs).length) return;
            const res = await run('info', () => api<FormTemplateDetail>(`/admin/templates/${t.id}/info`, { method: 'PUT', body: { ...value, expectedUpdatedAt: updatedAt() } }));
            if (res) {
              onSaved(res);
              setMessage({ ok: true, text: 'مشخصات ذخیره شد.' });
            }
          }}
        >
          <InfoFields value={value} onChange={setValue} errors={errors} disabled={!editable || busy === 'info'} />
          {message ? <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-[14px] text-success' : 'text-[14px] text-danger'}>{message.text}</p> : null}
          {editable ? (
            <div className="border-t border-border pt-5">
              <Button variant="accent" type="submit" loading={busy === 'info'} disabled={!dirty}>ذخیره‌ی مشخصات</Button>
            </div>
          ) : null}
        </form>
      </Card>

      {canManage ? (
        <aside className="min-w-0 space-y-4" aria-label="کارهای دیگر">
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-text-strong">رونوشت</h2>
            <p className="mt-1 text-[13px] leading-6 text-muted">قالب تازه‌ای با همین پرسش‌ها می‌سازد، بدون نسخه‌های منتشرشده. برای ساختن فرم مشابه برای کاربرد دیگر.</p>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              loading={busy === 'copy'}
              onClick={async () => {
                await beforeChange();
                const res = await run('copy', () => api<FormTemplateDetail>('/admin/templates', { method: 'POST', body: { name: `رونوشت ${t.name}`.slice(0, 120), purpose: t.purpose, description: t.description ?? '', copyOf: t.id } }));
                if (res) router.push(templateHref(res.id));
              }}
            >
              <Copy aria-hidden /> ساخت رونوشت
            </Button>
          </Card>
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-text-strong">{t.status === 'active' ? 'بایگانی' : 'بازگردانی'}</h2>
            <p className="mt-1 text-[13px] leading-6 text-muted">
              {t.status === 'active'
                ? 'قالب بایگانی‌شده در انتخاب‌ها دیده نمی‌شود و ویرایش نمی‌شود. فعالیت‌هایی که از نسخه‌های آن استفاده می‌کنند، بدون تغییر ادامه می‌دهند.'
                : 'قالب دوباره فعال و قابل ویرایش می‌شود.'}
            </p>
            <Button variant="secondary" className="mt-3 w-full" loading={busy === 'status'} onClick={() => (t.status === 'active' ? setConfirm(true) : void setStatus('active'))}>
              {t.status === 'active' ? <><Archive aria-hidden /> بایگانی قالب</> : <><ArchiveRestore aria-hidden /> بازگردانی قالب</>}
            </Button>
          </Card>
        </aside>
      ) : null}

      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="بایگانی این قالب؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>انصراف</Button>
            <Button
              loading={busy === 'status'}
              onClick={async () => {
                await setStatus('archived');
                setConfirm(false);
              }}
            >
              بایگانی
            </Button>
          </>
        }
      >
        «{t.name}» از فهرست قالب‌های فعال بیرون می‌رود. هر وقت لازم شد، می‌توانید آن را بازگردانید.
      </Dialog>
    </div>
  );

  async function setStatus(status: 'active' | 'archived') {
    await beforeChange();
    const res = await run('status', () => api<FormTemplateDetail>(`/admin/templates/${t.id}/status`, { method: 'PUT', body: { status, expectedUpdatedAt: updatedAt() } }));
    if (res) onSaved(res);
  }
}
