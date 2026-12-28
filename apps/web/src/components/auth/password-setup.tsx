'use client';

import { newPasswordSchema, type PasswordStatus, type RequestOtpResult } from '@radar/contracts';
import { Button } from '@radar/ui';
import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { FormError } from './form-bits';
import { OtpInput } from './otp-input';
import { useCountdown } from './code-step';
import { PasswordField } from './password-field';

export function PasswordSetup({
  status, onDone, onSkip, showIcon = true, accentAction = false,
}: {
  status: PasswordStatus;
  showIcon?: boolean;
  accentAction?: boolean;
  onDone: () => void;
  onSkip?: () => void;
}) {
  const submitVariant = accentAction ? 'accent' : 'primary';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [proof, setProof] = useState<string | null>(null);
  const [resendIn, setResendIn] = useCountdown();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsCode, setNeedsCode] = useState(!status.hasPassword && !status.canEnroll);
  async function requestCode() {
    setBusy(true); setError(null);
    try {
      const r = await api<RequestOtpResult>('/auth/password/setup-code', { method: 'POST' });
      setSent(true); setCode(''); setResendIn(r.resendAfter);
    } catch (e) { setError((e as ClientApiError).message); }
    finally { setBusy(false); }
  }
  async function verifyCode(e: FormEvent) {
    e.preventDefault(); setError(null);
    if (code.length !== 5) { setError('کد تأیید را کامل وارد کنید.'); return; }
    setBusy(true);
    try {
      const r = await api<{ proof: string }>('/auth/password/setup-verify', { method: 'POST', body: { code } });
      setProof(r.proof); setCode('');
    } catch (e) { setError((e as ClientApiError).message); setCode(''); }
    finally { setBusy(false); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null);
    const result = newPasswordSchema.safeParse(password);
    if (!result.success) { setError(result.error.issues[0]?.message ?? 'رمز معتبر نیست.'); return; }
    if (confirm !== password) { setError('تکرار رمز عبور یکسان نیست.'); return; }
    if (needsCode && !proof) { setError('کد تأیید را کامل وارد کنید.'); return; }
    setBusy(true);
    try {
      await api('/auth/password/set', { method: 'POST', body: { password, ...(status.hasPassword ? { currentPassword } : {}), ...(needsCode ? { proof } : {}) } });
      setPassword(''); setConfirm(''); setCurrentPassword(''); setCode(''); setProof(null);
      onDone();
    } catch (e) {
      const err = e as ClientApiError;
      if (err.status === 401 && !status.hasPassword) { setNeedsCode(true); setProof(null); setSent(false); setCode(''); setPassword(''); setConfirm(''); }
      setError(err.message);
    }
    finally { setBusy(false); }
  }
  if (needsCode && !proof) return (
    <form onSubmit={verifyCode} noValidate>
      {showIcon ? <span className="site-icon mb-6 flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><KeyRound className="size-6" aria-hidden /></span> : null}
      <h1 className="text-[26px] font-bold">تأیید شماره موبایل</h1>
      <p className="mt-2 leading-7 text-muted">ابتدا شماره موبایل خود را تأیید کنید، سپس رمز عبور را تعیین خواهید کرد.</p>
      <div className="mt-6 space-y-4">
        {sent ? <OtpInput label="کد تأیید" value={code} onChange={setCode} onComplete={setCode} disabled={busy} /> : null}
        <Button type="button" variant={accentAction && !sent ? 'accent' : 'secondary'} className="w-full" loading={busy && !sent} disabled={busy || resendIn > 0} onClick={requestCode}>
          {resendIn > 0 ? `ارسال دوباره تا ${resendIn} ثانیه` : 'دریافت کد تأیید شماره'}
        </Button>
      </div>
      <FormError message={error} />
      {sent ? <Button type="submit" variant={submitVariant} size="lg" className="mt-6 w-full" loading={busy}>تأیید کد و ادامه</Button> : null}
      {onSkip && !status.requiresMfa ? <Button type="button" variant="secondary" size="lg" className="mt-3 w-full" disabled={busy} onClick={onSkip}>فعلاً نه</Button> : null}
    </form>
  );
  return (
    <form onSubmit={submit} noValidate>
      {showIcon ? <span className="site-icon mb-6 flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><KeyRound className="size-6" aria-hidden /></span> : null}
      <h1 className="text-[26px] font-bold">{status.hasPassword ? 'تغییر رمز عبور' : 'تعیین رمز عبور'}</h1>
      <p className="mt-2 leading-7 text-muted">{status.requiresMfa ? 'رمز عبور حداقل ۸ نویسه داشته باشد. ورود بعدی با رمز عبور و کد پیامکی انجام می‌شود.' : 'با تعیین رمز، دفعات بعد می‌توانید بدون پیامک وارد شوید. رمز عبور حداقل ۸ نویسه داشته باشد.'}</p>
      <div className="mt-6 space-y-4">
        {status.hasPassword ? <PasswordField id="current-password" label="رمز عبور فعلی" value={currentPassword} onChange={setCurrentPassword} current disabled={busy} /> : null}
        <PasswordField id="new-password" label="رمز عبور جدید" value={password} onChange={setPassword} disabled={busy} />
        <PasswordField id="confirm-password" label="تکرار رمز عبور" value={confirm} onChange={setConfirm} disabled={busy} />
      </div>
      <FormError message={error} />
      <Button type="submit" variant={submitVariant} size="lg" className="mt-6 w-full" loading={busy}>ذخیره رمز عبور</Button>
      {onSkip && !status.requiresMfa ? <Button type="button" variant="secondary" size="lg" className="mt-3 w-full" disabled={busy} onClick={onSkip}>فعلاً نه</Button> : null}
    </form>
  );
}
