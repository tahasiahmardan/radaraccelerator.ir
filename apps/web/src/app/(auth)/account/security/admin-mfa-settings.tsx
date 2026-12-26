'use client';

import { OTP_LENGTH, type AdminMfaResult } from '@radar/contracts';
import { Button } from '@radar/ui';
import { useState, type FormEvent } from 'react';
import { useCountdown } from '@/components/auth/code-step';
import { OtpInput } from '@/components/auth/otp-input';
import { PasswordField } from '@/components/auth/password-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

export function AdminMfaSettings({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [resendIn, setResendIn] = useCountdown();
  const action = enabled ? 'غیرفعال کردن' : 'فعال کردن';

  function close() {
    setEditing(false);
    setPassword('');
    setCode('');
    setSent(false);
    setError(null);
  }

  async function submit(e: FormEvent, resend = false) {
    e.preventDefault();
    if (busy) return;
    if (!password) { setError('رمز عبور فعلی را وارد کنید.'); return; }
    if (sent && !resend && code.length !== OTP_LENGTH) { setError('کد تأیید را کامل وارد کنید.'); return; }
    setBusy(true);
    setError(null);
    try {
      const result = await api<AdminMfaResult>('/auth/password/admin-mfa', {
        method: 'POST', body: { enabled: !enabled, currentPassword: password, ...(sent && !resend ? { code } : {}) },
      });
      if (result.ok) {
        close();
        onChange(!enabled);
        setSaved(true);
      } else {
        setSent(true);
        setCode('');
        setResendIn(result.resendAfter);
      }
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="admin-mfa-title" className="mt-8 space-y-4 border-t border-border pt-6">
      <h2 id="admin-mfa-title" className="text-lg font-bold">ورود دومرحله‌ای</h2>
      <p className="text-sm leading-7 text-muted" role="status">
        {enabled ? 'فعال است. برای ورود هم رمز عبور و هم کد پیامکی لازم است.' : 'غیرفعال است. برای ورود، رمز عبور یا کد پیامکی به‌تنهایی کافی است.'}
        {saved ? ' تغییر ذخیره شد و نشست‌های دیگر پایان یافتند.' : null}
      </p>
      {!editing ? (
        <Button type="button" variant="secondary" className="w-full" onClick={() => { setEditing(true); setSaved(false); }}>
          {action} ورود دومرحله‌ای
        </Button>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          {enabled ? <p className="text-sm leading-7 text-danger">با غیرفعال کردن، هر کسی که فقط رمز عبور یا کد پیامکی شما را داشته باشد می‌تواند وارد حساب مدیر شود.</p> : null}
          <PasswordField id="mfa-password" current label="رمز عبور فعلی مدیر" value={password} onChange={setPassword} disabled={busy || sent} />
          {sent ? (
            <>
              <p className="text-sm text-muted">کد پیامکی تغییر تنظیمات ورود را وارد کنید.</p>
              <OtpInput label="کد تأیید تغییر ورود" value={code} onChange={setCode} onComplete={setCode} disabled={busy} />
              <Button type="button" variant="ghost" disabled={busy || resendIn > 0} onClick={e => void submit(e, true)}>
                {resendIn > 0 ? `ارسال دوباره تا ${toPersianDigits(String(resendIn))} ثانیه` : 'ارسال دوباره کد'}
              </Button>
            </>
          ) : null}
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={busy} disabled={!sent && resendIn > 0}>
              {sent ? `تأیید و ${action}` : resendIn > 0 ? `ارسال دوباره تا ${toPersianDigits(String(resendIn))} ثانیه` : 'ارسال کد تأیید'}
            </Button>
            <Button type="button" variant="ghost" onClick={close} disabled={busy}>انصراف</Button>
          </div>
        </form>
      )}
    </section>
  );
}
