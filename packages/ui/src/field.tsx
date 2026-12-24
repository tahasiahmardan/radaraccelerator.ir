import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from './cn';

const control =
  'w-full rounded-control border border-border-strong bg-surface px-3.5 text-[15px] text-text placeholder:text-muted/70 transition-[border-color,box-shadow] duration-150 hover:border-[color-mix(in_oklab,var(--color-border-strong)_70%,var(--color-text))] focus-visible:border-focus focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)] disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted aria-[invalid=true]:border-danger';

export interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}

/** Label above the control (never placeholder-as-label); hint and error as text under it. */
export function Field({ id, label, hint, error, required, optional, children, className }: FieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="flex items-center gap-1 text-sm font-medium text-text-strong">
        {label}
        {required ? <span className="text-danger" aria-hidden>*</span> : null}
        {optional ? <span className="font-normal text-muted">(اختیاری)</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[13px] text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function describedBy(id: string, { hint, error }: { hint?: string; error?: string }) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, 'h-[var(--control-h)]', props.type === 'file' && 'min-w-0 cursor-pointer py-[calc((var(--control-h)_-_26px)/2)] leading-6 file:me-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-surface-2 file:px-2 file:py-0 file:text-sm file:leading-6 file:text-text', className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, 'min-h-28 py-2.5 leading-7', className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(control, 'h-[var(--control-h)] appearance-none ps-3.5 pe-10', className)} {...props}>
        {children}
      </select>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden fill="none">
        <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

const box =
  'peer size-5 shrink-0 cursor-pointer appearance-none border border-border-strong bg-surface transition-colors duration-150 checked:border-primary checked:bg-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)] disabled:cursor-not-allowed disabled:opacity-50';

export function Checkbox({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={cn('relative inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]', className)}>
      <input type="checkbox" className={cn(box, 'rounded-[6px]')} {...props} />
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute start-0.5 size-4 text-on-primary opacity-0 peer-checked:opacity-100" aria-hidden fill="none">
        <path d="m5 12 5 5 9-10" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </label>
  );
}

export function Radio({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={cn('relative inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]', className)}>
      <input type="radio" className={cn(box, 'rounded-full')} {...props} />
      <span className="pointer-events-none absolute start-[6px] size-2 rounded-full bg-on-primary opacity-0 peer-checked:opacity-100" aria-hidden />
      {label}
    </label>
  );
}

export function Switch({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={cn('relative inline-flex min-h-11 cursor-pointer items-center gap-3 text-[15px]', className)}>
      <input
        type="checkbox"
        role="switch"
        className="peer h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-border-strong transition-colors duration-150 checked:bg-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)] disabled:opacity-50"
        {...props}
      />
      <span className="pointer-events-none absolute start-0.5 size-5 rounded-full bg-white shadow-card transition-transform duration-150 rtl:peer-checked:-translate-x-5 ltr:peer-checked:translate-x-5" aria-hidden />
      {label}
    </label>
  );
}
