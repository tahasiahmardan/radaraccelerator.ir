'use client';

import { WORKSPACE_BASE_PATH, normalizeMobile, type Me, type RequestOtpResult, type PasswordStatus, type OtpSignInResult, type PasswordSignInResult } from '@radar/contracts';
import { Button } from '@radar/ui';
import { Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CodeStep, useCodeRequest } from '@/components/auth/code-step';
import { FormError, TestCodeHint } from '@/components/auth/form-bits';
import { PasswordField } from '@/components/auth/password-field';
import { PasswordSetup } from '@/components/auth/password-setup';
import { MobileField } from '@/components/auth/mobile-field';
import { api, type ClientApiError } from '@/lib/client-api';

const INVALID_MOBILE = 'شماره‌ی موبایل معتبر نیست. نمونه: ۰۹۱۲۳۴۵۶۷۸۹';

export function LoginForm({ next, devHint }: { next: string | null; devHint: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<'mobile' | 'code' | 'setup' | 'existing-password'>('mobile');
  const [method, setMethod] = useState<'otp' | 'password'>('otp');
  const [password, setPassword] = useState('');
  const [proof, setProof] = useState<string | null>(null);
  const [setup, setSetup] = useState<PasswordStatus | null>(null);
  const [destination, setDestination] = useState('/');
  const [mobile, setMobile] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCodeRequest();

  async function requestCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    const normalized = normalizeMobile(mobile);
    if (!normalized) {
      setFieldError(INVALID_MOBILE);
      return;
    }
    setFieldError(undefined);
    if (method === 'otp' && cooldown.resume(normalized)) { setMobile(normalized); setStep('code'); return; }
    setBusy(true);
    try {
      if (method === 'password') {
        const r = await api<PasswordSignInResult>('/auth/password/sign-in', { method: 'POST', body: { mobile: normalized, password } });
        setMobile(normalized);
        if (r.ok) {
          await finish(false);
          return;
        }
        setStep('code');
        cooldown.record(`password:${normalized}`, r.resendAfter, true);
        return;
      }
      const r = await api<RequestOtpResult>('/auth/otp/request', { method: 'POST', body: { mobile: normalized } });
      setMobile(normalized);
      setStep('code');
      cooldown.record(normalized, r.resendAfter, true);
    } catch (err) {
      const e2 = err as ClientApiError;
      if (e2.status === 429 && e2.retryAfter && e2.retryAfter > 0 && (method === 'otp' || step === 'code')) {
        setMobile(normalized);
        cooldown.record(method === 'otp' ? normalized : `password:${normalized}`, e2.retryAfter, false);
        setStep('code');
      } else {
        setError(e2.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function verify(code: string) {
    setError(null);
    setBusy(true);
    try {
      if (method === 'password') {
        const r = await api<PasswordSignInResult>('/auth/password/sign-in', { method: 'POST', body: { mobile, password, code } });
        if (!r.ok) throw { message: 'کد را دوباره دریافت کنید.' };
      } else {
        const r = await api<OtpSignInResult>('/auth/otp/verify', { method: 'POST', body: { mobile, code } });
        cooldown.forget(mobile);
        if (!r.ok) { setProof(r.proof); setPassword(''); setStep('existing-password'); setBusy(false); return; }
      }
      await finish(method === 'otp');
    } catch (err) {
      setError((err as ClientApiError).message);
      setBusy(false);
    }
  }

  async function verifyExistingPassword(e: FormEvent) {
    e.preventDefault(); setError(null);
    if (!proof || !password) { setError('رمز عبور را وارد کنید.'); return; }
    setBusy(true);
    try {
      const r = await api<PasswordSignInResult>('/auth/password/sign-in', { method: 'POST', body: { mobile, password, proof } });
      if (!r.ok) throw { message: 'تأیید شماره لازم است.' };
      setProof(null); await finish(false);
    } catch (err) { setError((err as ClientApiError).message); }
    finally { setBusy(false); }
  }

  function go(path: string) { router.replace(path); router.refresh(); }
  async function finish(offerPassword: boolean) {
    setPassword('');
    const me = await api<Me>('/me');
    const home = me.workspaces[0];
    const path = next ?? (home ? WORKSPACE_BASE_PATH[home] : '/');
    if (offerPassword) {
      const status = await api<PasswordStatus>('/auth/password/status');
      if (!status.hasPassword) {
        setDestination(path); setSetup(status); setStep('setup'); setBusy(false); return;
      }
    }
    go(path);
  }

  if (step === 'existing-password') return (
    <form onSubmit={verifyExistingPassword} noValidate>
      <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link"><Smartphone className="size-6" aria-hidden /></span>
      <h1 className="mt-6 text-[26px] font-bold">رمز عبور خود را وارد کنید</h1>
      <p className="mt-2 leading-7 text-muted">شماره موبایل تأیید شد. برای ورود امن، رمز فعلی حساب را وارد کنید.</p>
      <div className="mt-6"><PasswordField id="login-password" label="رمز عبور" value={password} onChange={setPassword} current disabled={busy} /></div>
      <FormError message={error} />
      <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>ورود</Button>
      <Button type="button" variant="secondary" className="mt-3 w-full" disabled={busy} onClick={() => { setProof(null); setPassword(''); setError(null); setStep('mobile'); }}>بازگشت به ورود</Button>
    </form>
  );

  if (step === 'setup' && setup) {
    return <PasswordSetup status={setup} onDone={() => go(destination)} onSkip={() => go(destination)} />;
  }

  return (
    <>
      {step === 'mobile' ? (
        <form onSubmit={requestCode} noValidate>
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link">
            <Smartphone className="size-6" aria-hidden />
          </span>
          <h1 className="mt-6 text-[26px] font-bold">ورود به رادار</h1>
          <p className="mt-2 leading-7 text-muted">روش ورود خود را انتخاب کنید و شماره‌ی موبایل حساب را وارد کنید.</p>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button type="button" variant={method === 'otp' ? 'primary' : 'secondary'} disabled={busy} aria-pressed={method === 'otp'} onClick={() => { setMethod('otp'); setError(null); setPassword(''); }}>کد پیامکی</Button>
            <Button type="button" variant={method === 'password' ? 'primary' : 'secondary'} disabled={busy} aria-pressed={method === 'password'} onClick={() => { setMethod('password'); setError(null); }}>رمز عبور</Button>
          </div>
          <div className="mt-6 space-y-5">
            <MobileField value={mobile} onChange={(v) => { setMobile(v); setFieldError(undefined); }} error={fieldError} autoFocus />
            {method === 'password' ? <PasswordField id="login-password" label="رمز عبور" value={password} onChange={setPassword} current disabled={busy} /> : null}
          </div>
          <FormError message={error} />
          <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>{method === 'otp' ? 'دریافت کد ورود' : 'ورود با رمز عبور'}</Button>
          <p className="mt-8 text-center text-sm text-muted">
            حساب ندارید؟{' '}
            <Link href="/register" className="font-medium text-link hover:underline">ثبت‌نام شرکت</Link>
          </p>
          <p className="mt-2 text-center text-sm">
            <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-muted underline-offset-4 hover:text-text-strong hover:underline">
              رمز عبور را فراموش کرده‌اید یا کد نمی‌رسد؟
            </Link>
          </p>
        </form>
      ) : (
        <CodeStep
          mobile={mobile}
          title={method === 'otp' ? 'کد ورود را وارد کنید' : 'تأیید دومرحله‌ای'}
          submitLabel="ورود"
          busy={busy}
          error={error}
          resendIn={cooldown.left}
          sent={cooldown.sent}
          onBack={() => { setStep('mobile'); setError(null); }}
          onResend={() => requestCode()}
          onSubmit={verify}
        />
      )}
      {devHint ? <TestCodeHint /> : null}
    </>
  );
}
