'use client';

import { Field, Input } from '@radar/ui';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

export function PasswordField({ id, label, value, onChange, current = false, disabled = false }: {
  id: string; label: string; value: string; onChange: (v: string) => void; current?: boolean; disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field id={id} label={label} required>
      <div className="flex min-w-0 items-stretch gap-2">
        <Input id={id} name={id} type={visible ? 'text' : 'password'}
          dir="rtl" autoComplete={current ? 'current-password' : 'new-password'}
          value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} maxLength={128} className="min-w-0 flex-1 text-right" aria-required />
        <button type="button" disabled={disabled} aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
          aria-pressed={visible} onClick={() => setVisible(!visible)} className="site-icon flex min-h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-border-strong bg-surface text-text-strong transition-colors duration-300 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50">
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      </div>
    </Field>
  );
}
