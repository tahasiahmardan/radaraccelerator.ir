'use client';

import type { FaqItem } from '@radar/contracts';
import { Search, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';

const GENERAL = 'عمومی';
/** Arabic and Persian letter forms are matched alike, so «ي» finds «ی». */
const norm = (s: string) => s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ').toLowerCase();

/** FAQ grouped by category, with an instant search over questions and answers. */
export function FaqList({ items }: { items: FaqItem[] }) {
  const [q, setQ] = useState('');
  const inputId = useId();
  const groups = useMemo(() => {
    const needle = norm(q.trim());
    const hits = needle ? items.filter((f) => norm(`${f.question} ${f.answer}`).includes(needle)) : items;
    const map = new Map<string, FaqItem[]>();
    for (const f of hits) map.set(f.category ?? GENERAL, [...(map.get(f.category ?? GENERAL) ?? []), f]);
    return [...map.entries()];
  }, [items, q]);
  const count = groups.reduce((n, [, g]) => n + g.length, 0);

  return (
    <div>
      <div className="relative max-w-[520px]">
        <label htmlFor={inputId} className="sr-only">جست‌وجو در سؤالات</label>
        <Search className="site-glyph pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id={inputId}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جست‌وجو در سؤالات"
          className="h-12 w-full rounded-control border border-border-strong bg-surface ps-12 pe-12 text-[15px] placeholder:text-muted focus-visible:border-focus focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)] [&::-webkit-search-cancel-button]:hidden"
        />
        {q ? (
          <button type="button" onClick={() => setQ('')} aria-label="پاک کردن جست‌وجو" className="site-icon absolute end-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-[8px] text-muted transition-colors duration-300 hover:bg-surface-2">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <p role="status" className="mt-3 h-6 text-sm text-muted">{q.trim() ? (count ? `${count.toLocaleString('fa-IR')} سؤال پیدا شد` : '') : ''}</p>

      {count === 0 ? (
        <div className="mt-4 rounded-card border border-dashed border-border-strong bg-surface px-6 py-12 text-center">
          <p className="font-semibold">سؤالی با «{q.trim()}» پیدا نشد</p>
          <p className="mt-1.5 text-[15px] text-muted">عبارت کوتاه‌تری را امتحان کنید یا از طریق فرم تماس با ما سؤال کنید.</p>
        </div>
      ) : (
        <div className="mt-4 space-y-10">
          {groups.map(([cat, list]) => (
            <section key={cat} aria-label={cat}>
              <h2 className="text-[20px] font-bold">{cat}</h2>
              <div className="mt-3 divide-y divide-border rounded-card border border-border bg-surface px-5 md:px-6">
                {list.map((f) => <FaqQuestion key={f.id} item={f} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function FaqQuestion({ item }: { item: FaqItem }) {
  const [expanded, setExpanded] = useState(false);
  const answerId = useId();

  return (
    <div className="py-4">
      <h3>
        <button type="button" aria-controls={answerId} aria-expanded={expanded}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 text-start font-semibold"
          onClick={() => setExpanded((open) => !open)}>
          {item.question}
          <span aria-hidden className={`site-icon grid size-7 shrink-0 place-items-center rounded-full border border-border text-muted transition-[background-color,color,transform,rotate] duration-300 motion-reduce:transition-none ${expanded ? 'rotate-45' : ''}`}>+</span>
        </button>
      </h3>
      <div id={answerId} aria-hidden={!expanded}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="min-h-0 overflow-hidden">
          <p className="whitespace-pre-line pt-2 pb-1 text-[15px] leading-8 text-muted">{item.answer}</p>
        </div>
      </div>
    </div>
  );
}
