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
      <div className="relative">
        <Input id={id} name={id} type={visible ? 'text' : 'password'}
          dir="ltr" autoComplete={current ? 'current-password' : 'new-password'}
          value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} maxLength={128} className="pe-12" />
        <button type="button" disabled={disabled} aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
          aria-pressed={visible} onClick={() => setVisible(!visible)} className="absolute end-1 top-0 flex h-full w-11 items-center justify-center text-muted">
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </button>
      </div>
    </Field>
  );
}
