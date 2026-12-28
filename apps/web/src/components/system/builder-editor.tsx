'use client';

import {
  REPORT_LIMITS,
  REPORT_OPS_BY_TYPE,
  reportDefinitionProblems,
  reportOpLabel,
  reportOpNeedsValue,
  type ReportDefinition,
  type ReportFieldDef,
  type ReportFilter,
  type ReportFilterOp,
  type ReportSourceView,
} from '@radar/contracts';
import { Alert, Button, Checkbox, cn, Input, Select } from '@radar/ui';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition } from 'react';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { builderHref } from './paths';

const chip = (active: boolean) =>
  cn(
    'inline-flex min-h-10 items-center rounded-full border px-3.5 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
    active ? 'border-primary bg-primary-soft font-semibold text-text-strong' : 'border-border bg-surface text-muted hover:text-text',
  );

function blankFilter(f: ReportFieldDef): ReportFilter {
  const op = REPORT_OPS_BY_TYPE[f.type][0]!;
  return f.type === 'enum' ? { field: f.key, op, values: [] } : f.type === 'bool' ? { field: f.key, op, value: 'true' } : { field: f.key, op, value: '' };
}

/**
 * The report definition: columns, filters (all or any), sort and search (Admin §10.1; 7.3b, P-63).
 * Applying puts the definition in the address, so the server runs it and the result can be shared.
 */
export function BuilderEditor({ source, initial, saved }: { source: ReportSourceView; initial: ReportDefinition; saved?: string }) {
  const router = useRouter();
  const uid = useId();
  const [pending, start] = useTransition();
  const [columns, setColumns] = useState<string[]>(initial.columns);
  const [filters, setFilters] = useState<ReportFilter[]>(initial.filters);
  const [match, setMatch] = useState(initial.match);
  const [sort, setSort] = useState(initial.sort);
  const [q, setQ] = useState(initial.q);
  const [problems, setProblems] = useState<string[]>([]);
  const byKey = new Map(source.fields.map((f) => [f.key, f]));

  const def = (): ReportDefinition => ({ source: source.key, columns: source.fields.map((f) => f.key).filter((k) => columns.includes(k)), filters, match, sort, q: q.trim() });

  function apply() {
    const d = def();
    const found = d.columns.length ? reportDefinitionProblems(d, source.fields) : ['دست‌کم یک ستون انتخاب کنید.'];
    setProblems(found);
    if (found.length) return;
    start(() => router.push(builderHref(d, { saved }), { scroll: false }));
  }

  function toggleColumn(k: string) {
    setColumns((c) => (c.includes(k) ? c.filter((x) => x !== k) : c.length >= REPORT_LIMITS.columns ? c : [...c, k]));
  }
  const setFilter = (i: number, next: ReportFilter) => setFilters((fs) => fs.map((f, j) => (j === i ? next : f)));

  return (
    <div className="space-y-6 p-4 md:p-5" aria-busy={pending}>
      <fieldset>
        <legend className="flex w-full items-baseline justify-between gap-3 font-semibold text-text-strong">
          ستون‌ها
          <span className="text-[13px] font-normal text-muted">{columns.length.toLocaleString('fa-IR')} از {source.fields.length.toLocaleString('fa-IR')}</span>
        </legend>
        <div className="mt-2 grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {source.fields.map((f) => <Checkbox key={f.key} label={f.label} checked={columns.includes(f.key)} onChange={() => toggleColumn(f.key)} />)}
        </div>
      </fieldset>

      <fieldset className="border-t border-border pt-5">
        <legend className="sr-only">فیلترها</legend>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-text-strong">فیلترها</h3>
          {filters.length > 1 ? (
            <div role="radiogroup" aria-label="ترکیب فیلترها" className="flex gap-2">
              <button type="button" role="radio" aria-checked={match === 'all'} className={chip(match === 'all')} onClick={() => setMatch('all')}>همه‌ی شرط‌ها برقرار باشد</button>
              <button type="button" role="radio" aria-checked={match === 'any'} className={chip(match === 'any')} onClick={() => setMatch('any')}>دست‌کم یکی برقرار باشد</button>
            </div>
          ) : null}
        </div>
        {filters.length ? (
          <ol className="mt-3 space-y-3">
            {filters.map((f, i) => {
              const field = byKey.get(f.field) ?? source.fields[0]!;
              return (
                <li key={i} className="rounded-[12px] border border-border bg-surface-2/40 p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                    <Select aria-label={`ستون فیلتر ${i + 1}`} value={f.field} onChange={(e) => setFilter(i, blankFilter(byKey.get(e.target.value)!))}>
                      {source.fields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                    </Select>
                    <Select aria-label={`شرط فیلتر ${i + 1}`} value={f.op} onChange={(e) => setFilter(i, { ...f, op: e.target.value as ReportFilterOp })}>
                      {REPORT_OPS_BY_TYPE[field.type].map((op) => <option key={op} value={op}>{reportOpLabel(field.type, op)}</option>)}
                    </Select>
                    <Button variant="ghost" size="icon" aria-label={`حذف فیلتر ${i + 1}`} onClick={() => setFilters((fs) => fs.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </div>
                  {reportOpNeedsValue(f.op) ? <div className="mt-2"><FilterValue id={`${uid}-v${i}`} field={field} filter={f} onChange={(next) => setFilter(i, next)} /></div> : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-2 text-[14px] text-muted">بدون فیلتر، همه‌ی ردیف‌های این منبع نمایش داده می‌شود.</p>
        )}
        {filters.length < REPORT_LIMITS.filters ? (
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setFilters((fs) => [...fs, blankFilter(source.fields[0]!)])}>
            <Plus aria-hidden className="size-4" />
            افزودن فیلتر
          </Button>
        ) : null}
      </fieldset>

      <fieldset className="grid grid-cols-1 gap-3 border-t border-border pt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
        <legend className="sr-only">مرتب‌سازی و جست‌وجو</legend>
        <label className="space-y-1.5">
          <span className="text-[14px] font-medium">مرتب‌سازی بر اساس</span>
          <Select value={sort?.field ?? ''} onChange={(e) => setSort(e.target.value ? { field: e.target.value, dir: sort?.dir ?? 'asc' } : null)}>
            <option value="">ترتیب منبع</option>
            {source.fields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </Select>
        </label>
        <label className="space-y-1.5">
          <span className="text-[14px] font-medium">جهت</span>
          <Select value={sort?.dir ?? 'asc'} disabled={!sort} onChange={(e) => sort && setSort({ ...sort, dir: e.target.value as 'asc' | 'desc' })}>
            <option value="asc">صعودی (کم به زیاد، قدیم به جدید)</option>
            <option value="desc">نزولی (زیاد به کم، جدید به قدیم)</option>
          </Select>
        </label>
        <label className="space-y-1.5">
          <span className="text-[14px] font-medium">جست‌وجو در ستون‌های انتخاب‌شده</span>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input type="search" value={q} maxLength={REPORT_LIMITS.q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} className="ps-9" placeholder="مثلاً نام شرکت" />
          </div>
        </label>
      </fieldset>

      {problems.length ? (
        <Alert tone="danger" title="گزارش را نمی‌شود ساخت">
          <ul className="list-disc space-y-0.5 ps-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2 border-t border-border pt-5">
        <Button variant="accent" onClick={apply} loading={pending}>نمایش گزارش</Button>
        <Button variant="ghost" onClick={() => { setColumns(source.defaultColumns); setFilters([]); setMatch('all'); setSort(source.defaultSort); setQ(''); setProblems([]); }}>
          بازگشت به پیش‌فرض
        </Button>
      </div>
    </div>
  );
}

function FilterValue({ id, field, filter, onChange }: { id: string; field: ReportFieldDef; filter: ReportFilter; onChange: (f: ReportFilter) => void }) {
  if (field.type === 'enum') {
    const values = filter.values ?? [];
    const toggle = (v: string) => onChange({ ...filter, values: values.includes(v) ? values.filter((x) => x !== v) : [...values, v] });
    return (
      <div role="group" aria-label={`گزینه‌های ${field.label}`} className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
        {field.options?.length ? field.options.map((o) => (
          <button key={o.value} type="button" aria-pressed={values.includes(o.value)} className={chip(values.includes(o.value))} onClick={() => toggle(o.value)}>{o.label}</button>
        )) : <span className="text-[14px] text-muted">گزینه‌ای برای انتخاب نیست.</span>}
      </div>
    );
  }
  if (field.type === 'bool') {
    return (
      <Select aria-label={field.label} value={filter.value ?? 'true'} onChange={(e) => onChange({ ...filter, value: e.target.value })}>
        <option value="true">بله</option>
        <option value="false">خیر</option>
      </Select>
    );
  }
  if (field.type === 'date') return <JalaliDateField id={id} label={field.label} value={filter.value ?? ''} onChange={(v) => onChange({ ...filter, value: v })} />;
  const numeric = field.type === 'number' || field.type === 'money';
  return (
    <div className="relative">
      <Input
        aria-label={`مقدار ${field.label}`}
        inputMode={numeric ? 'decimal' : undefined}
        dir={numeric ? 'ltr' : undefined}
        value={filter.value ?? ''}
        maxLength={200}
        onChange={(e) => onChange({ ...filter, value: numeric ? e.target.value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^\d.-]/g, '') : e.target.value })}
        className={cn(field.type === 'money' && 'ps-16')}
      />
      {field.type === 'money' ? <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">تومان</span> : null}
    </div>
  );
}
