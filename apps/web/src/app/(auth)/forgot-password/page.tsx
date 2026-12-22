import { pageMetadata } from '@/lib/page-metadata';
import { ResetForm } from './reset-form';

export const metadata = { ...pageMetadata({ title: 'بازیابی دسترسی', description: 'بازیابی رمز عبور حساب رادار با تأیید شماره‌ی موبایل.', path: '/forgot-password' }), robots: { index: false } };

export default function ForgotPasswordPage() {
  return <ResetForm />;
}
