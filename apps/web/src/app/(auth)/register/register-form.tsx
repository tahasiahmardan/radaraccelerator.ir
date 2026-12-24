'use client';

import {
  WORKSPACE_BASE_PATH,
  registerDetailsSchema,
  type RegisterResult,
  type PasswordStatus,
  type RequestOtpResult,
} from '@radar/contracts';
import { Button, Field, Input, buttonVariants, cn } from '@radar/ui';
import { BadgeCheck, Building2, Rocket, UserRoundCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { CodeStep, useCodeRequest } from '@/components/auth/code-step';
import { FormError, TestCodeHint } from '@/components/auth/form-bits';
import { PasswordSetup } from '@/components/auth/password-setup';
import { MobileField } from '@/components/auth/mobile-field';
import { api, type ClientApiError } from '@/lib/client-api';

type Details = { fullName: string; companyName: string; mobile: string };
type FieldErrors = Partial<Record<keyof Details, string>>;
const COMPANY_HOME = WORKSPACE_BASE_PATH.company;

export function RegisterForm({ program, devHint }: { program: { title: string; path: string } | null; devHint: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<'details' | 'code' | 'existing' | 'setup'>('details');
  const [setup, setSetup] = useState<PasswordStatus | null>(null);
  const [details, setDetails] = useState<Details>({ fullName: '', companyName: '', mobile: '' });
  const [clean, setClean] = useState<Details | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCodeRequest();

  const set = (key: keyof Details) => (value: string) => {
    setDetails((d) => ({ ...d, [key]: value }));
    setFieldErrors((f) => ({ ...f, [key]: undefined }));
  };

  async function sendCode(data: Details) {
    setError(null);
    if (cooldown.resume(data.mobile)) { setStep('code'); return; }
    setBusy(true);
    try {
      const r = await api<RequestOtpResult>('/auth/otp/request', { method: 'POST', body: { mobile: data.mobile, purpose: 'register' } });
      setStep('code');
      cooldown.record(data.mobile, r.resendAfter, true);
    } catch (err) {
      const e2 = err as ClientApiError;
      if (e2.status === 429 && e2.retryAfter && e2.retryAfter > 0) {
        cooldown.record(data.mobile, e2.retryAfter, false);
        setStep('code');
      } else {
        setError(e2.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function submitDetails(e: FormEvent) {
    e.preventDefault();
    const parsed = registerDetailsSchema.safeParse(details);
    if (!parsed.success) {
      const errs: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Details;
        errs[key] ??= issue.message;
      }
      setFieldErrors(errs);
      document.getElementById(Object.keys(errs)[0] ?? '')?.focus();
      return;
    }
    setClean(parsed.data);
    void sendCode(parsed.data);
  }

  async function register(code: string) {
    if (!clean) return;
    setError(null);
    setBusy(true);
    try {
      const r = await api<RegisterResult>('/auth/register', { method: 'POST', body: { ...clean, code } });
      if (r.created) {
        const status = await api<PasswordStatus>('/auth/password/status');
        if (!status.hasPassword) { setSetup(status); setStep('setup'); setBusy(false); return; }
        router.replace(COMPANY_HOME);
        router.refresh();
        return;
      }
      setStep('existing');
      setBusy(false);
    } catch (err) {
      const e2 = err as ClientApiError;
      const back = Object.fromEntries(Object.entries(e2.fields ?? {}).filter(([k]) => k in details)) as FieldErrors;
      if (Object.keys(back).length) {
        setFieldErrors(back);
        setStep('details');
      } else {
        setError(e2.message);
      }
      setBusy(false);
    }
  }

  if (step === 'setup' && setup) {
    const go = () => { router.replace(COMPANY_HOME); router.refresh(); };
    return <PasswordSetup status={setup} onDone={go} onSkip={go} />;
  }

  if (step === 'existing') {
    return (
      <div>
        <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link">
          <UserRoundCheck className="size-6" aria-hidden />
        </span>
        <h1 className="mt-6 text-[26px] font-bold">این شماره از قبل حساب دارد</h1>
        <p className="mt-2 leading-7 text-muted">
          با همین شماره وارد حساب قبلی خود شدید. اطلاعاتی که در این فرم نوشتید ذخیره نشد و حساب قبلی بدون تغییر ماند.
        </p>
        <Link href={COMPANY_HOME} onClick={() => router.refresh()} className={cn(buttonVariants({ size: 'lg' }), 'mt-8 w-full')}>
          رفتن به فضای کاری
        </Link>
      </div>
    );
  }

  return (
    <>
      {step === 'details' ? (
        <form onSubmit={submitDetails} noValidate>
          <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link">
            <Rocket className="size-6" aria-hidden />
          </span>
          <p className="mt-6 text-sm font-medium text-muted">مرحله‌ی ۱ از ۲</p>
          <h1 className="mt-1 text-[26px] font-bold">ثبت‌نام شرکت</h1>
          <p className="mt-2 leading-7 text-muted">
            با ساخت حساب، فضای کاری شرکت شما باز می‌شود و از همان‌جا برای برنامه‌های رادار درخواست می‌دهید.
          </p>
          {program ? (
            <div className="mt-6 flex gap-3 rounded-card border border-primary/30 bg-primary-soft/60 p-4">
              <BadgeCheck className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
              <div className="text-sm leading-6">
                <div className="text-muted">برنامه‌ای که انتخاب کردید</div>
                <Link href={`/programs/${program.path}`} className="font-semibold text-text-strong hover:underline">{program.title}</Link>
                <div className="mt-1 text-muted">بعد از ثبت‌نام، درخواست این برنامه را از فضای کاری شرکت ثبت می‌کنید.</div>
              </div>
            </div>
          ) : null}
          <div className="mt-8 space-y-5">
            <Field id="fullName" label="نام و نام خانوادگی" error={fieldErrors.fullName} required>
              <Input
                id="fullName"
                name="fullName"
                autoComplete="name"
                value={details.fullName}
                onChange={(e) => set('fullName')(e.target.value)}
                aria-invalid={!!fieldErrors.fullName || undefined}
                aria-describedby={fieldErrors.fullName ? 'fullName-error' : undefined}
                aria-required
              />
            </Field>
            <Field id="companyName" label="نام شرکت یا تیم" hint="اگر هنوز شرکت ثبت‌شده ندارید، نام تیم را بنویسید." error={fieldErrors.companyName} required>
              <div className="relative">
                <Building2 className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
                <Input
                  id="companyName"
                  name="companyName"
                  autoComplete="organization"
                  value={details.companyName}
                  onChange={(e) => set('companyName')(e.target.value)}
                  aria-invalid={!!fieldErrors.companyName || undefined}
                  aria-describedby={fieldErrors.companyName ? 'companyName-error' : 'companyName-hint'}
                  aria-required
                  className="ps-11"
                />
              </div>
            </Field>
            <MobileField value={details.mobile} onChange={set('mobile')} error={fieldErrors.mobile} required />
          </div>
          <FormError message={error} />
          <Button type="submit" size="lg" className="mt-7 w-full" loading={busy}>دریافت کد تأیید</Button>
          <p className="mt-8 text-center text-sm text-muted">
            قبلاً ثبت‌نام کرده‌اید؟{' '}
            <Link href="/login" className="font-medium text-link hover:underline">ورود</Link>
          </p>
        </form>
      ) : (
        <CodeStep
          mobile={clean?.mobile ?? ''}
          title="تأیید شماره‌ی موبایل"
          submitLabel="ساخت حساب"
          busy={busy}
          error={error}
          resendIn={cooldown.left}
          sent={cooldown.sent}
          onBack={() => { setStep('details'); setError(null); }}
          onResend={() => clean && sendCode(clean)}
          onSubmit={register}
        />
      )}
      {devHint ? <TestCodeHint /> : null}
    </>
  );
}
