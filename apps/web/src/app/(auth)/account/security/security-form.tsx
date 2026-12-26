'use client';

import type { PasswordStatus } from '@radar/contracts';
import { Button, buttonVariants, cn } from '@radar/ui';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AdminMfaSettings } from './admin-mfa-settings';
import { PasswordSetup } from '@/components/auth/password-setup';
import { api, type ClientApiError } from '@/lib/client-api';

export function SecurityForm({ home, admin }: { home: string; admin: boolean }) {
  const [status, setStatus] = useState<PasswordStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const load = () => { setError(null); void api<PasswordStatus>('/auth/password/status').then(setStatus).catch((e: ClientApiError) => setError(e.message)); };
  useEffect(load, []);
  const mfa = admin && status?.hasPassword ? (
    <AdminMfaSettings enabled={status.requiresMfa} onChange={(requiresMfa) => setStatus({ ...status, requiresMfa })} />
  ) : null;
  if (done) return <div><h1 className="text-2xl font-bold">رمز عبور ذخیره شد</h1><p role="status" className="mt-3 text-muted">نشست‌های دیگر حساب شما پایان یافتند.</p>{mfa}<Link href={home} className={cn(buttonVariants({ size: 'lg' }), 'mt-6 w-full')}>بازگشت به فضای کاری</Link></div>;
  if (!status) return <div><h1 className="text-2xl font-bold">امنیت حساب</h1><p role="status" className="mt-3 text-muted">{error ?? 'در حال بارگذاری…'}</p>{error ? <Button type="button" className="mt-4" onClick={load}>تلاش دوباره</Button> : null}</div>;
  return <div><PasswordSetup status={status} onDone={() => { setDone(true); load(); }} />{mfa}<Link href={home} className="mt-4 inline-flex min-h-11 items-center text-link">بازگشت به فضای کاری</Link></div>;
}
