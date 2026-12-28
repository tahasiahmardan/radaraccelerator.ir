'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

type Question = { id: string; question: string; answer: string };

export function HomeFaq({ items }: { items: Question[] }) {
  const [open, setOpen] = useState<string | null>(items[0]?.id ?? null);
  const prefix = useId();
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = list.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    // Keep the following section stable even when answers wrap differently on mobile.
    // Measure the natural text heights, never the animated containers.
    const headings = Array.from(root.querySelectorAll('h3'));
    const answers = Array.from(root.querySelectorAll('p'));
    const measure = () => {
      const questions = headings.reduce((sum, h) => sum + h.offsetHeight, 0);
      const tallest = Math.max(0, ...answers.map(p => p.offsetHeight));
      root.style.minHeight = `${questions + tallest}px`;
    };
    const observer = new ResizeObserver(measure);
    for (const el of [...headings, ...answers]) observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [items]);

  return (
    <div ref={list} className="min-w-0">
      {items.map((q, i) => {
        const expanded = open === q.id;
        const id = `${prefix}-answer-${i}`;
        return (
          <div key={q.id}>
            <h3 className={i === 0 ? 'pb-3' : 'border-t border-border py-3'}>
              <button type="button" aria-controls={id} aria-expanded={expanded}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 text-start font-semibold"
                onClick={() => setOpen(expanded ? null : q.id)}>
                {q.question}
                <ChevronDown className={`site-glyph size-5 shrink-0 text-muted transition-transform duration-300 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} aria-hidden />
              </button>
            </h3>
            <div id={id} aria-hidden={!expanded}
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
              <div className="min-h-0 overflow-hidden">
                <p className="whitespace-pre-line pb-3 text-[15px] leading-8 text-muted">{q.answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
