'use client';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem {
  key: string;
  label: string;
  content: ReactNode;
  count?: number;
}

/** Accessible tabs (WAI-ARIA): arrow keys move in reading direction (RTL aware). */
export function Tabs({ items, defaultKey, className }: { items: TabItem[]; defaultKey?: string; className?: string }) {
  const [active, setActive] = useState(defaultKey ?? items[0]?.key);
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKey(e: KeyboardEvent, i: number) {
    const dir = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const n = (i + dir + items.length) % items.length;
    setActive(items[n]!.key);
    refs.current[n]?.focus();
  }
  return (
    <div className={className}>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border">
        {items.map((t, i) => {
          const on = t.key === active;
          return (
            <button
              key={t.key}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              id={`${id}-t-${t.key}`}
              aria-selected={on}
              aria-controls={`${id}-p-${t.key}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.key)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                '-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-[14.5px] transition-colors duration-300',
                on ? 'border-primary font-semibold text-text-strong' : 'border-transparent text-muted hover:text-text',
              )}
            >
              {t.label}
              {t.count !== undefined ? <span className="rounded-full bg-surface-2 px-2 text-xs tabular text-muted">{t.count.toLocaleString('fa-IR')}</span> : null}
            </button>
          );
        })}
      </div>
      {items.map((t) => (
        <div key={t.key} role="tabpanel" id={`${id}-p-${t.key}`} aria-labelledby={`${id}-t-${t.key}`} hidden={t.key !== active} className="pt-5">
          {t.content}
        </div>
      ))}
    </div>
  );
}
