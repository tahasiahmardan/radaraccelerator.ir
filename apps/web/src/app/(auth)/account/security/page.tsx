import { PRIVILEGED_ROLES, WORKSPACE_BASE_PATH } from '@radar/contracts';
import { redirect } from 'next/navigation';
import { getMe } from '@/lib/server-api';
import { pageMetadata } from '@/lib/page-metadata';
import { SecurityForm } from './security-form';

export const metadata = { ...pageMetadata({ title: 'امنیت حساب', description: 'تنظیم رمز عبور حساب رادار', path: '/account/security' }), robots: { index: false } };
export default async function AccountSecurityPage() {
  const me = await getMe().catch(() => null);
  if (!me) redirect('/login?next=%2Faccount%2Fsecurity');
  return <SecurityForm admin={me.roles.some(role => PRIVILEGED_ROLES.includes(role))} home={me.workspaces[0] ? WORKSPACE_BASE_PATH[me.workspaces[0]] : '/'} />;
}
