'use client';

import { newPasswordSchema, normalizeMobile, type RequestOtpResult } from '@radar/contracts';
import { Button, buttonVariants, cn } from '@radar/ui';
import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useCountdown } from '@/components/auth/code-step';
import { FormError } from '@/components/auth/form-bits';
import { MobileField } from '@/components/auth/mobile-field';
import { OtpInput } from '@/components/auth/otp-input';
import { PasswordField } from '@/components/auth/password-field';
import { api, type ClientApiError } from '@/lib/client-api';

export function ResetForm() {
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'mobile' | 'code' | 'done'>('mobile');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useCountdown();
  async function request(e?: FormEvent) {
    e?.preventDefault(); setError(null);
    const normalized = normalizeMobile(mobile);
    if (!normalized) { setError('شماره‌ی موبایل معتبر نیست.'); return; }
    setBusy(true);
    try {
      const r = await api<RequestOtpResult>('/auth/otp/request', { method: 'POST', body: { mobile: normalized, purpose: 'password_reset' } });
      setMobile(normalized); setCode(''); setStep('code'); setLeft(r.resendAfter);
    } catch (e) { setError((e as ClientApiError).message); }
    finally { setBusy(false); }
  }
  async function reset(e: FormEvent) {
    e.preventDefault(); setError(null);
    const parsed = newPasswordSchema.safeParse(password);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'رمز معتبر نیست.'); return; }
    if (confirm !== password || code.length !== 5) { setError('کد و تکرار رمز را بررسی کنید.'); return; }
    setBusy(true);
    try {
      await api('/auth/password/reset', { method: 'POST', body: { mobile, code, password } });
      setPassword(''); setConfirm(''); setCode(''); setStep('done');
    } catch (e) { setError((e as ClientApiError).message); }
    finally { setBusy(false); }
  }
  return (
    <div>
      <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><KeyRound className="size-6" aria-hidden /></span>
      <h1 className="mt-6 text-[26px] font-bold">بازیابی دسترسی</h1>
      {step === 'done' ? <p role="status" className="mt-4 leading-7 text-text-strong">رمز جدید ذخیره شد؛ برای ورود دوباره از آن استفاده کنید.</p> :
        <form onSubmit={step === 'mobile' ? request : reset} noValidate>
          <p className="mt-2 leading-7 text-muted">برای بازیابی رمز، شماره‌ی موبایل حساب خود را تأیید کنید. مدیران برای بازیابی رمز باید از پشتیبانی کمک بگیرند.</p>
          <div className="mt-6 space-y-4">
            {step === 'mobile' ? <MobileField value={mobile} onChange={setMobile} /> : <>
              <p className="text-sm text-muted">کد به <span dir="ltr">{mobile}</span> ارسال می‌شود.</p>
              <button type="button" className="min-h-11 font-medium text-link" onClick={() => { setStep('mobile'); setError(null); }}>ویرایش شماره</button>
              <OtpInput label="کد تأیید" value={code} onChange={setCode} onComplete={setCode} disabled={busy} />
              <Button type="button" variant="secondary" disabled={busy || left > 0} className="w-full" onClick={() => void request()}>{left > 0 ? `ارسال مجدد تا ${left} ثانیه` : 'ارسال مجدد کد'}</Button>
              <PasswordField id="reset-password" label="رمز عبور جدید" value={password} onChange={setPassword} disabled={busy} />
              <PasswordField id="reset-confirm-password" label="تکرار رمز عبور" value={confirm} onChange={setConfirm} disabled={busy} />
            </>}
          </div>
          <FormError message={error} />
          <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>{step === 'mobile' ? 'دریافت کد تأیید' : 'ذخیره رمز جدید'}</Button>
        </form>}
      <p className="mt-5 text-sm leading-7 text-muted">اگر کد پیامکی نمی‌رسد یا شماره‌ی موبایل شما تغییر کرده است، با پشتیبانی تماس بگیرید. کد و رمز خود را با هیچ‌کس به اشتراک نگذارید.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href="/login" className={cn(buttonVariants({ size: 'lg' }), 'w-full')}>بازگشت به ورود</Link>
        <Link href="/contact" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full')}>تماس با پشتیبانی</Link>
      </div>
    </div>
  );
}
