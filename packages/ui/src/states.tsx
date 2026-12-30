import type { ReactNode } from 'react';
import { cn } from './cn';

export interface StateProps {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  tone?: 'neutral' | 'danger' | 'locked';
}

const ICON_BG = {
  neutral: 'bg-primary-soft text-link',
  danger: 'bg-danger-soft text-danger',
  locked: 'bg-surface-2 text-muted',
} as const;

/** Shared shape for empty, error and locked states: icon, one-line title, why, one next step. */
export function StatePanel({ icon, title, description, action, className, tone = 'neutral' }: StateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      {icon ? <div className={cn('flex size-12 items-center justify-center rounded-[14px] [&_svg]:size-6', tone !== 'danger' && 'site-icon', ICON_BG[tone])}>{icon}</div> : null}
      <h2 className="mt-4 text-[17px] font-semibold">{title}</h2>
      {description ? <p className="mt-1.5 max-w-[42ch] text-[14.5px] leading-7 text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[8px] bg-surface-2', className)} aria-hidden />;
}
