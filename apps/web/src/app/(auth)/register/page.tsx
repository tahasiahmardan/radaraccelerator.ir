import { WORKSPACE_BASE_PATH } from '@radar/contracts';
import { redirect } from 'next/navigation';
import { showTestHint } from '@/components/auth/form-bits';
import { pageMetadata } from '@/lib/page-metadata';
import { getMe, getPublicProgram } from '@/lib/server-api';
import { RegisterForm } from './register-form';

export const metadata = pageMetadata({
  title: 'ثبت نام',
  description: 'ساخت حساب شرکت یا تیم در رادار با شماره‌ی موبایل؛ بعد از ثبت‌نام از فضای کاری شرکت برای برنامه‌ها درخواست می‌دهید.',
  path: '/register',
});

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ program?: string }> }) {
  const { program: slug } = await searchParams;
  const me = await getMe().catch(() => null);
  if (me?.workspaces[0]) redirect(WORKSPACE_BASE_PATH[me.workspaces[0]]);
  // Only a published program whose application window is open is named on the form.
  const program = slug && /^[\w-]{1,80}$/.test(slug) ? await getPublicProgram(slug).catch(() => null) : null;
  return (
    <RegisterForm
      program={program?.applicationOpen ? { title: program.title, path: program.path } : null}
      devHint={showTestHint()}
    />
  );
}
