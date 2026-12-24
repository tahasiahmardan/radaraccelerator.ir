'use client';

import { newPasswordSchema, normalizeMobile, type RequestOtpResult } from '@radar/contracts';
import { Button, buttonVariants, cn } from '@radar/ui';
import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CodeStep, useCodeRequest } from '@/components/auth/code-step';
import { FormError } from '@/components/auth/form-bits';
import { MobileField } from '@/components/auth/mobile-field';
import { PasswordField } from '@/components/auth/password-field';
import { api, type ClientApiError } from '@/lib/client-api';

export function ResetForm() {
  const [mobile, setMobile] = useState('');
  const [proof, setProof] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState<'mobile' | 'code' | 'password' | 'done'>('mobile');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCodeRequest();
  async function request(e?: FormEvent) {
    e?.preventDefault(); setError(null);
    const normalized = normalizeMobile(mobile);
    if (!normalized) { setError('شماره‌ی موبایل معتبر نیست.'); return; }
    if (cooldown.resume(normalized)) { setMobile(normalized); setProof(null); setStep('code'); return; }
    setBusy(true);
    try {
      const r = await api<RequestOtpResult>('/auth/otp/request', { method: 'POST', body: { mobile: normalized, purpose: 'password_reset' } });
      setMobile(normalized); setProof(null); setStep('code'); cooldown.record(normalized, r.resendAfter, true);
    } catch (e) {
      const err = e as ClientApiError;
      if (err.status === 429 && err.retryAfter && err.retryAfter > 0) { setMobile(normalized); setStep('code'); cooldown.record(normalized, err.retryAfter, false); }
      else { setError(err.message); }
    } finally { setBusy(false); }
  }
  async function verify(code: string) {
    setBusy(true); setError(null);
    try {
      const r = await api<{ proof: string }>('/auth/password/reset-verify', { method: 'POST', body: { mobile, code } });
      cooldown.forget(mobile); setProof(r.proof); setStep('password');
    } catch (e) { setError((e as ClientApiError).message); }
    finally { setBusy(false); }
  }
  async function reset(e: FormEvent) {
    e.preventDefault(); setError(null);
    const parsed = newPasswordSchema.safeParse(password);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'رمز معتبر نیست.'); return; }
    if (confirm !== password) { setError('تکرار رمز عبور یکسان نیست.'); return; }
    if (!proof) { setStep('mobile'); return; }
    setBusy(true);
    try {
      await api('/auth/password/reset', { method: 'POST', body: { mobile, proof, password } });
      setPassword(''); setConfirm(''); setProof(null); setStep('done');
    } catch (e) {
      const err = e as ClientApiError;
      setError(err.message);
      if (err.status === 401) { setProof(null); setPassword(''); setConfirm(''); setStep('mobile'); }
    } finally { setBusy(false); }
  }
  return (
    <div>
      {step === 'code' ? <CodeStep mobile={mobile} title="تأیید شماره موبایل" submitLabel="تأیید کد و ادامه" busy={busy} error={error} resendIn={cooldown.left} sent={cooldown.sent}
        onBack={() => { setStep('mobile'); setError(null); }} onResend={() => void request()} onSubmit={verify} /> : <>
        <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><KeyRound className="size-6" aria-hidden /></span>
        <h1 className="mt-6 text-[26px] font-bold">{step === 'password' ? 'تعیین رمز عبور جدید' : 'بازیابی دسترسی'}</h1>
        {step === 'done' ? <p role="status" className="mt-4 leading-7 text-text-strong">رمز جدید ذخیره شد؛ برای ورود دوباره از آن استفاده کنید.</p> :
          <form onSubmit={step === 'mobile' ? request : reset} noValidate>
            <p className="mt-2 leading-7 text-muted">{step === 'mobile' ? 'برای بازیابی رمز، شماره‌ی موبایل حساب خود را تأیید کنید.' : 'شماره موبایل تأیید شد. رمز عبور جدیدی با حداقل ۸ نویسه انتخاب کنید.'}</p>
            <div className="mt-6 space-y-4">
              {step === 'mobile' ? <MobileField value={mobile} onChange={setMobile} /> : <>
                <PasswordField id="reset-password" label="رمز عبور جدید" value={password} onChange={setPassword} disabled={busy} />
                <PasswordField id="reset-confirm-password" label="تکرار رمز عبور" value={confirm} onChange={setConfirm} disabled={busy} />
              </>}
            </div>
            <FormError message={error} />
            <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>{step === 'mobile' ? 'دریافت کد تأیید' : 'ذخیره رمز جدید'}</Button>
          </form>}
      </>}
      <p className="mt-5 text-sm leading-7 text-muted">اگر کد پیامکی نمی‌رسد یا شماره‌ی موبایل شما تغییر کرده است، با پشتیبانی تماس بگیرید.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href="/login" className={cn(buttonVariants({ size: 'lg' }), 'w-full')}>بازگشت به ورود</Link>
        <Link href="/contact" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full')}>تماس با پشتیبانی</Link>
      </div>
    </div>
  );
}
