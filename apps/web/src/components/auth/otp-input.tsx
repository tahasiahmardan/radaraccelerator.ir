'use client';

import { OTP_LENGTH, toAsciiDigits } from '@radar/contracts';
import { cn } from '@radar/ui';
import { useLayoutEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { toPersianDigits } from '@/lib/format';

/**
 * One box per digit (design 1.3). Accepts Persian or Latin digits, typing, paste and the phone's
 * one-time-code autofill, and keeps the digits contiguous so the value is always a prefix.
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  invalid,
  disabled,
  describedBy,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
  label: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (i: number) => refs.current[Math.max(0, Math.min(i, OTP_LENGTH - 1))]?.focus();
  const pendingFocus = useRef<number | null>(null);

  // Focus the next box only once the controlled value has been committed. Otherwise its
  // onFocus sees the old prefix length and immediately redirects focus back to the old box.
  useLayoutEffect(() => {
    const i = pendingFocus.current;
    if (i === null) return;
    pendingFocus.current = null;
    refs.current[i]?.focus();
  }, [value]);

  function write(index: number, digits: string) {
    const at = Math.min(index, value.length);
    const next = (value.slice(0, at) + digits).slice(0, OTP_LENGTH);
    if (next !== value) pendingFocus.current = Math.min(next.length, OTP_LENGTH - 1);
    onChange(next);
    // If the value did not change, there may be no React commit to wait for.
    if (next === value) focus(next.length);
    if (next.length === OTP_LENGTH) onComplete(next);
  }

  function onInput(i: number, raw: string) {
    let digits = toAsciiDigits(raw).replace(/\D/g, '');
    // Typing into a filled box leaves the old digit beside the new one: keep only the new one.
    if (digits.length === 2 && value[i] && digits.includes(value[i]!)) digits = digits.replace(value[i]!, '');
    if (digits) write(i, digits);
    else if (!raw) onChange(value.slice(0, i));
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !value[i] && i > 0) {
      e.preventDefault();
      onChange(value.slice(0, i - 1));
      focus(i - 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focus(Math.min(i + 1, value.length));
    }
  }

  function onPaste(i: number, e: ClipboardEvent<HTMLInputElement>) {
    const digits = toAsciiDigits(e.clipboardData.getData('text')).replace(/\D/g, '');
    if (!digits) return;
    e.preventDefault();
    write(i, digits);
  }

  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className="flex justify-center gap-2" dir="ltr">
      {Array.from({ length: OTP_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          id={i === 0 ? 'code' : undefined}
          aria-label={i === 0 ? label : `رقم ${toPersianDigits(String(i + 1))} از ${toPersianDigits(String(OTP_LENGTH))}`}
          value={value[i] ?? ''}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={(e) => onPaste(i, e)}
          onFocus={(e) => (i > value.length ? focus(value.length) : e.target.select())}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          className={cn(
            'aspect-square w-full min-w-0 max-w-14 flex-1 rounded-control border border-border-strong bg-surface text-center text-xl font-bold text-text-strong',
            'transition-[border-color,box-shadow] duration-150 focus-visible:border-focus focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)]',
            'disabled:bg-surface-2 aria-[invalid=true]:border-danger',
          )}
        />
      ))}
    </div>
  );
}
