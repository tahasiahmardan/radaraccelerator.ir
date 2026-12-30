import { WORKSPACE_BASE_PATH } from '@radar/contracts';
import { redirect } from 'next/navigation';
import { safeNext, showTestHint } from '@/components/auth/form-bits';
import { pageMetadata } from '@/lib/page-metadata';
import { getMe } from '@/lib/server-api';
import { LoginForm } from './login-form';
import { DemoLoginForm } from './demo-login-form';

export const metadata = { ...pageMetadata({ title: 'ورود', description: 'ورود به فضای کاری رادار با شماره‌ی موبایل، رمز عبور یا کد پیامکی.', path: '/login' }), robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; demo?: string }> }) {
  const { next, demo } = await searchParams;
  const me = await getMe().catch(() => null);
  if (me?.workspaces[0]) redirect(safeNext(next) ?? WORKSPACE_BASE_PATH[me.workspaces[0]]);
  if (demo === '1') return <DemoLoginForm next={safeNext(next)} />;
  return <LoginForm next={safeNext(next)} devHint={showTestHint()} />;
}
