'use client';

import { demoLoginSchema, WORKSPACE_BASE_PATH, type Me } from '@radar/contracts';
import { Button, Field, Input } from '@radar/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-bits';
import { PasswordField } from '@/components/auth/password-field';
import { api, type ClientApiError } from '@/lib/client-api';

export function DemoLoginForm({ next }: { next: string | null }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = demoLoginSchema.safeParse({ username, password });
    if (!parsed.success) { setError('شناسهٔ آزمایشی و رمز عبور را بررسی کنید.'); return; }
    setBusy(true);
    try {
      await api<{ ok: true }>('/auth/demo/sign-in', { method: 'POST', body: parsed.data });
      const me = await api<Me>('/me');
      const home = me.workspaces[0];
      setPassword('');
      router.replace(next ?? (home ? WORKSPACE_BASE_PATH[home] : '/'));
      router.refresh();
    } catch (err) {
      setError((err as ClientApiError).message ?? 'ورود انجام نشد.');
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      <h1 className="text-[26px] font-bold">ورود آزمایشی رادار</h1>
      <p className="mt-2 leading-7 text-muted">شناسه و رمز اختصاصی حساب آزمایشی را وارد کنید.</p>
      <div className="mt-6 space-y-5">
        <Field id="demo-username" label="شناسهٔ آزمایشی" required>
          <Input id="demo-username" name="username" value={username} onChange={(e) => setUsername(e.target.value)}
            dir="ltr" autoComplete="username" placeholder="demo-user-03" disabled={busy} maxLength={32} required />
        </Field>
        <PasswordField id="demo-password" label="رمز عبور" value={password} onChange={setPassword} current disabled={busy} />
      </div>
      <FormError message={error} />
      <Button type="submit" variant="accent" size="lg" className="mt-6 w-full" loading={busy}>ورود با رمز عبور</Button>
      <p className="mt-5 text-center text-sm"><Link href="/login" className="text-link hover:underline">بازگشت به ورود معمولی</Link></p>
    </form>
  );
}
