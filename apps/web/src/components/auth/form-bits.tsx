import { CircleAlert, Info } from 'lucide-react';

/** The form-level error under the fields, announced to screen readers. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p id="auth-error" role="alert" className="mt-3 flex items-start gap-2 text-sm leading-6 text-danger">
      <CircleAlert className="site-glyph mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

/** Shown only on development and staging, never in production. */
export function TestCodeHint() {
  return (
    <div className="mt-8 flex gap-2 rounded-control border border-dashed border-border-strong bg-surface-2 p-3 text-xs leading-6 text-muted">
      <Info className="site-glyph mt-0.5 size-4 shrink-0" aria-hidden />
      <span>محیط آزمایشی: کد تأیید ۱۱۱۱۱ است. فهرست حساب‌های آزمایشی در docs/process/test-accounts.md.</span>
    </div>
  );
}

/** Same-site relative paths only; never protocol-relative or absolute URLs. */
export function safeNext(next: string | undefined): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : null;
}

export const showTestHint = () => process.env.NODE_ENV !== 'production' || process.env.APP_ENV === 'staging';
