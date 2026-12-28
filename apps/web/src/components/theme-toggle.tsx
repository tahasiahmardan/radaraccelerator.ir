'use client';

import { cn } from '@radar/ui';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/client-api';

type Theme = 'light' | 'dark' | 'system';
const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'روشن', Icon: Sun },
  { value: 'dark', label: 'تیره', Icon: Moon },
  { value: 'system', label: 'سیستم', Icon: Monitor },
];

/** Applies instantly; saved to the account when signed in, otherwise to a cookie. */
export function ThemeToggle({ initial, signedIn, onInk = false }: { initial: Theme; signedIn: boolean; onInk?: boolean }) {
  const [theme, setTheme] = useState<Theme>(initial);

  function choose(value: Theme) {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    document.cookie = `radar_theme=${value}; path=/; max-age=31536000; samesite=lax`;
    if (signedIn) void api('/me/preferences', { method: 'PATCH', body: { theme: value } }).catch(() => undefined);
  }

  return (
    <div role="radiogroup" aria-label="تم" className={cn('inline-flex rounded-control border p-0.5', onInk ? 'border-on-ink/15 bg-on-ink/5' : 'border-border bg-surface-2')}>
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          title={label}
          onClick={() => choose(value)}
          className={cn(
            'site-icon grid size-8 place-items-center rounded-[8px] transition-colors duration-300',
            onInk ? 'text-on-ink/60 hover:text-on-ink' : 'text-muted',
            theme === value && (onInk ? 'bg-on-ink text-ink-block hover:text-ink-block' : 'bg-surface text-text-strong shadow-card'),
          )}
        >
          <Icon className="size-4" aria-hidden />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}
