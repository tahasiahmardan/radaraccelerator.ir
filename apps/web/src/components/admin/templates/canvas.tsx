'use client';

import { DEFAULT_UPLOAD_MB, DOCUMENT_FILE_KINDS, FILE_KIND_LABELS, FIELD_TYPE_LABELS, FIELD_TYPES, FORM_LIMITS, MAX_UPLOAD_MB, newFormId, type FieldType, type FormDefinition, type FormField, type FormSection } from '@radar/contracts';
import { Badge, Button, Card, Checkbox, Dialog, Field, Input, Select, Switch, Textarea, cn } from '@radar/ui';
import { ArrowDown, ArrowUp, ChevronDown, CircleAlert, Copy, LayoutList, Plus, Trash2, X } from 'lucide-react';
import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { formatNumber, toPersianDigits } from '@/lib/format';
import type { Issues } from './builder';
import { FIELD_GROUPS, FIELD_ICONS, isChoice, newField, retype, typeLabel } from './field-meta';

type SetDef = Dispatch<SetStateAction<FormDefinition>>;

/** Immutable update through a mutable draft copy. */
const edit = (setDef: SetDef, fn: (d: FormDefinition) => void) =>
  setDef((prev) => {
    const next = structuredClone(prev);
    fn(next);
    return next;
  });

const move = <T,>(list: T[], i: number, by: number) => {
  const j = i + by;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
};

const fieldIssues = (issues: Issues, id: string) => Object.entries(issues).filter(([k]) => k.startsWith(`${id}.`));

/** The form as sections of questions. A question opens in place to edit; actions sit in its footer. */
export function Canvas({ def, setDef, issues, editable }: { def: FormDefinition; setDef: SetDef; issues: Issues; editable: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [paletteFor, setPaletteFor] = useState<string | null>(null);
  const [confirmSection, setConfirmSection] = useState<FormSection | null>(null);

  function addSection() {
    const id = newFormId();
    edit(setDef, (d) => d.sections.push({ id, title: `بخش ${toPersianDigits(String(d.sections.length + 1))}`, fields: [] }));
    setPaletteFor(id);
  }

  function addField(sectionId: string, type: FieldType) {
    const f = newField(type);
    edit(setDef, (d) => d.sections.find((s) => s.id === sectionId)?.fields.push(f));
    setPaletteFor(null);
    setOpenId(f.id);
  }

  if (!def.sections.length) {
    return (
      <Card className="flex flex-col items-center px-6 py-14 text-center">
        <div className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-link [&_svg]:size-6"><LayoutList aria-hidden /></div>
        <h2 className="mt-4 text-[17px] font-semibold">فرم هنوز خالی است</h2>
        <p className="mt-1.5 max-w-[46ch] text-[14.5px] leading-7 text-muted">
          پرسش‌ها در بخش‌ها چیده می‌شوند؛ مثلاً «اطلاعات شرکت» و «ارزیابی آمادگی صادراتی». با اولین بخش شروع کنید.
        </p>
        {editable ? (
          <Button variant="accent" className="mt-5" onClick={addSection}>
            <Plus aria-hidden /> افزودن اولین بخش
          </Button>
        ) : null}
      </Card>
    );
  }

  let n = 0;
  return (
    <div className="min-w-0 space-y-5">
      {def.sections.map((s, si) => {
        const sectionIssue = issues[`section:${s.id}.title`];
        return (
          <Card key={s.id} className="min-w-0 overflow-hidden p-0" aria-label={s.title || 'بخش بی‌عنوان'} role="group">
            <div className="space-y-2 border-b border-border bg-surface-2/50 p-4 md:p-5">
              <div className="flex min-h-10 items-center justify-between gap-3">
                <span className="tabular text-xs font-semibold text-muted">بخش {formatNumber(si + 1)} از {formatNumber(def.sections.length)}</span>
                {editable ? (
                  <div className="-me-2 flex shrink-0 items-center gap-0.5">
                    <IconButton label="بالا بردن بخش" onClick={() => edit(setDef, (d) => move(d.sections, si, -1))} disabled={si === 0}><ArrowUp aria-hidden /></IconButton>
                    <IconButton label="پایین بردن بخش" onClick={() => edit(setDef, (d) => move(d.sections, si, 1))} disabled={si === def.sections.length - 1}><ArrowDown aria-hidden /></IconButton>
                    <IconButton
                      label="حذف بخش"
                      onClick={() => (s.fields.length ? setConfirmSection(s) : edit(setDef, (d) => d.sections.splice(si, 1)))}
                      className="hover:text-danger"
                    >
                      <Trash2 aria-hidden />
                    </IconButton>
                  </div>
                ) : null}
              </div>
              {editable ? (
                <>
                  <Input
                    aria-label="عنوان بخش"
                    value={s.title}
                    maxLength={120}
                    onChange={(e) => edit(setDef, (d) => (d.sections[si]!.title = e.target.value))}
                    aria-invalid={!!sectionIssue || undefined}
                    className="font-semibold"
                  />
                  {sectionIssue ? <p className="text-[13px] text-danger">{sectionIssue}</p> : null}
                  <Textarea
                    aria-label="توضیح بخش"
                    placeholder="توضیح کوتاه برای پرکننده (اختیاری)"
                    value={s.description ?? ''}
                    maxLength={600}
                    onChange={(e) => edit(setDef, (d) => (d.sections[si]!.description = e.target.value || undefined))}
                    className="min-h-11 py-2 text-sm leading-6"
                    rows={2}
                  />
                </>
              ) : (
                <>
                  <h2 className="font-semibold text-text-strong">{s.title}</h2>
                  {s.description ? <p className="text-sm leading-6 text-muted">{s.description}</p> : null}
                </>
              )}
            </div>

            {s.fields.length ? (
              <ol className="divide-y divide-border">
                {s.fields.map((f, fi) => {
                  n += 1;
                  return (
                    <FieldRow
                      key={f.id}
                      n={n}
                      field={f}
                      open={openId === f.id}
                      onToggle={() => setOpenId(openId === f.id ? null : f.id)}
                      issues={fieldIssues(issues, f.id)}
                      editable={editable}
                      update={(fn) => edit(setDef, (d) => fn(d.sections[si]!.fields[fi]!))}
                      replace={(next) => edit(setDef, (d) => (d.sections[si]!.fields[fi] = next))}
                      moveBy={(by) => edit(setDef, (d) => move(d.sections[si]!.fields, fi, by))}
                      first={fi === 0}
                      last={fi === s.fields.length - 1}
                      duplicate={() => {
                        const copy: FormField = { ...structuredClone(f), id: newFormId(), options: f.options?.map((o) => ({ ...o, id: newFormId() })) };
                        edit(setDef, (d) => d.sections[si]!.fields.splice(fi + 1, 0, copy));
                        setOpenId(copy.id);
                      }}
                      remove={() => edit(setDef, (d) => d.sections[si]!.fields.splice(fi, 1))}
                    />
                  );
                })}
              </ol>
            ) : (
              <p className="px-5 py-6 text-center text-sm text-muted">این بخش هنوز پرسشی ندارد.</p>
            )}

            {editable ? (
              <div className="border-t border-border p-3">
                {paletteFor === s.id ? (
                  <Palette onPick={(type) => addField(s.id, type)} onClose={() => setPaletteFor(null)} />
                ) : (
                  <Button variant="ghost" className="w-full justify-center text-link" onClick={() => setPaletteFor(s.id)} disabled={s.fields.length >= FORM_LIMITS.fieldsPerSection}>
                    <Plus aria-hidden /> افزودن پرسش
                  </Button>
                )}
              </div>
            ) : null}
          </Card>
        );
      })}

      {editable && def.sections.length < FORM_LIMITS.sections ? (
        <button
          type="button"
          onClick={addSection}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-card border-2 border-dashed border-border-strong text-[15px] font-medium text-muted transition-colors hover:border-primary hover:text-link"
        >
          <Plus className="size-[18px]" aria-hidden /> افزودن بخش
        </button>
      ) : null}

      <Dialog
        open={!!confirmSection}
        onClose={() => setConfirmSection(null)}
        title="حذف این بخش؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmSection(null)}>انصراف</Button>
            <Button
              variant="destructive"
              onClick={() => {
                const id = confirmSection?.id;
                edit(setDef, (d) => (d.sections = d.sections.filter((x) => x.id !== id)));
                setConfirmSection(null);
              }}
            >
              حذف بخش
            </Button>
          </>
        }
      >
        «{confirmSection?.title}» و {formatNumber(confirmSection?.fields.length ?? 0)} پرسش آن از پیش‌نویس حذف می‌شود. نسخه‌های منتشرشده تغییری نمی‌کنند.
      </Dialog>
    </div>
  );
}

function IconButton({ label, onClick, disabled, children, className }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn('grid size-10 place-items-center rounded-control text-muted transition-colors hover:bg-surface-2 hover:text-text-strong disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-[18px]', className)}
    >
      {children}
    </button>
  );
}

function Palette({ onPick, onClose }: { onPick: (t: FieldType) => void; onClose: () => void }) {
  return (
    <div className="rounded-control border border-border bg-surface-2/40 p-3" role="group" aria-label="نوع پرسش">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-text-strong">چه نوع پرسشی؟</span>
        <IconButton label="بستن" onClick={onClose}><X aria-hidden /></IconButton>
      </div>
      <div className="space-y-3">
        {FIELD_GROUPS.map((g) => (
          <div key={g.label}>
            <div className="mb-1.5 text-xs text-muted">{g.label}</div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {g.types.map((type) => {
                const Icon = FIELD_ICONS[type];
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onPick(type)}
                    className="flex min-h-14 items-center gap-3 rounded-control border border-border bg-surface px-3 py-2 text-start transition-colors hover:border-primary hover:bg-primary-soft/40"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary-soft text-link"><Icon className="size-[18px]" aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium text-text-strong">{FIELD_TYPE_LABELS[type].label}</span>
                      <span className="block truncate text-xs text-muted">{FIELD_TYPE_LABELS[type].hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FieldRow({
  n,
  field: f,
  open,
  onToggle,
  issues,
  editable,
  update,
  replace,
  moveBy,
  first,
  last,
  duplicate,
  remove,
}: {
  n: number;
  field: FormField;
  open: boolean;
  onToggle: () => void;
  issues: [string, string][];
  editable: boolean;
  update: (fn: (f: FormField) => void) => void;
  replace: (f: FormField) => void;
  moveBy: (by: number) => void;
  first: boolean;
  last: boolean;
  duplicate: () => void;
  remove: () => void;
}) {
  const Icon = FIELD_ICONS[f.type];
  const err = (k: string) => issues.find(([key]) => key === `${f.id}.${k}` || key.startsWith(`${f.id}.${k}.`))?.[1];
  const id = `q-${f.id}`;
  return (
    <li className={cn(open && 'bg-surface-2/30')}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-editor`} className="flex w-full items-center gap-3 px-4 py-3.5 text-start hover:bg-surface-2/50 md:px-5">
        <span className="tabular w-6 shrink-0 text-center text-sm text-muted">{formatNumber(n)}</span>
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-muted"><Icon className="size-[18px]" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-text-strong">{f.label || 'بی‌عنوان'}</span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {[typeLabel(f.type), isChoice(f.type) ? `${formatNumber(f.options?.length ?? 0)} گزینه` : null, f.type === 'score' ? `وزن ${formatNumber(f.weight ?? 1)}` : null, f.required ? 'الزامی' : null]
              .filter(Boolean)
              .join('، ')}
          </span>
        </span>
        {issues.length ? (
          <Badge tone="danger" className="shrink-0"><CircleAlert className="size-3.5" aria-hidden /> ایراد</Badge>
        ) : null}
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open ? (
        <div id={`${id}-editor`} className="space-y-4 px-4 pb-4 md:px-5 md:ps-[68px]">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
            <Field id={`${id}-label`} label={f.type === 'score' ? 'معیار' : 'متن پرسش'} error={err('label')} required>
              <Input
                id={`${id}-label`}
                value={f.label}
                maxLength={200}
                autoFocus={editable && (f.label === 'پرسش بی‌عنوان' || f.label === 'معیار بی‌عنوان')}
                onFocus={(e) => (f.label === 'پرسش بی‌عنوان' || f.label === 'معیار بی‌عنوان') && e.currentTarget.select()}
                onChange={(e) => update((x) => (x.label = e.target.value))}
                disabled={!editable}
                aria-invalid={!!err('label') || undefined}
              />
            </Field>
            <Field id={`${id}-type`} label="نوع">
              <Select id={`${id}-type`} value={f.type} onChange={(e) => replace(retype(f, e.target.value as FieldType))} disabled={!editable}>
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>{FIELD_TYPE_LABELS[t].label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id={`${id}-help`} label="راهنما" hint="زیر پرسش، برای پرکننده دیده می‌شود." optional error={err('help')}>
            <Input id={`${id}-help`} value={f.help ?? ''} maxLength={400} onChange={(e) => update((x) => (x.help = e.target.value || undefined))} disabled={!editable} />
          </Field>

          <TypeSettings field={f} update={update} err={err} editable={editable} id={id} />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <Switch label="پاسخ الزامی است" checked={f.required} onChange={(e) => update((x) => (x.required = e.target.checked))} disabled={!editable} />
            {editable ? (
              <div className="flex items-center gap-1">
                <IconButton label="بالا بردن پرسش" onClick={() => moveBy(-1)} disabled={first}><ArrowUp aria-hidden /></IconButton>
                <IconButton label="پایین بردن پرسش" onClick={() => moveBy(1)} disabled={last}><ArrowDown aria-hidden /></IconButton>
                <IconButton label="رونوشت پرسش" onClick={duplicate}><Copy aria-hidden /></IconButton>
                <IconButton label="حذف پرسش" onClick={remove} className="hover:text-danger"><Trash2 aria-hidden /></IconButton>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </li>
  );
}

const numOrUndef = (v: string) => {
  const t = v.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).trim();
  if (t === '' || t === '-') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

function TypeSettings({ field: f, update, err, editable, id }: { field: FormField; update: (fn: (f: FormField) => void) => void; err: (k: string) => string | undefined; editable: boolean; id: string }) {
  if (isChoice(f.type)) {
    const options = f.options ?? [];
    return (
      <div className="space-y-2">
        <div className="text-sm font-medium text-text-strong">گزینه‌ها</div>
        <ol className="space-y-2">
          {options.map((o, oi) => (
            <li key={o.id} className="flex items-center gap-2">
              <span className={cn('size-4 shrink-0 border border-border-strong', f.type === 'single_choice' ? 'rounded-full' : 'rounded-[4px]')} aria-hidden />
              <Input
                aria-label={`گزینه‌ی ${toPersianDigits(String(oi + 1))}`}
                value={o.label}
                maxLength={120}
                onChange={(e) => update((x) => (x.options![oi]!.label = e.target.value))}
                disabled={!editable}
                aria-invalid={!!err(`options.${oi}`) || undefined}
                className="h-11"
              />
              {editable ? (
                <IconButton label={`حذف گزینه‌ی ${toPersianDigits(String(oi + 1))}`} onClick={() => update((x) => x.options!.splice(oi, 1))} className="hover:text-danger">
                  <X aria-hidden />
                </IconButton>
              ) : null}
            </li>
          ))}
        </ol>
        {err('options') ? <p className="text-[13px] text-danger">{err('options')}</p> : null}
        {editable && options.length < FORM_LIMITS.options ? (
          <Button
            variant="ghost"
            size="sm"
            className="text-link"
            onClick={() => update((x) => (x.options = [...(x.options ?? []), { id: newFormId(), label: `گزینه‌ی ${toPersianDigits(String((x.options?.length ?? 0) + 1))}` }]))}
          >
            <Plus aria-hidden /> افزودن گزینه
          </Button>
        ) : null}
      </div>
    );
  }
  if (f.type === 'number') {
    return (
      <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
        <Field id={`${id}-min`} label="کمینه" optional>
          <Input id={`${id}-min`} inputMode="numeric" defaultValue={f.min !== undefined ? toPersianDigits(String(f.min)) : ''} onChange={(e) => update((x) => (x.min = numOrUndef(e.target.value)))} disabled={!editable} />
        </Field>
        <Field id={`${id}-max`} label="بیشینه" optional error={err('max')}>
          <Input id={`${id}-max`} inputMode="numeric" defaultValue={f.max !== undefined ? toPersianDigits(String(f.max)) : ''} onChange={(e) => update((x) => (x.max = numOrUndef(e.target.value)))} disabled={!editable} aria-invalid={!!err('max') || undefined} />
        </Field>
      </div>
    );
  }
  if (f.type === 'file') {
    const kinds = f.fileKinds ?? [];
    return (
      <div className="space-y-4">
        <fieldset aria-describedby={err('fileKinds') ? `${id}-kinds-error` : undefined}>
          <legend className="mb-1.5 text-sm font-medium text-text-strong">نوع فایل‌های مجاز</legend>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {DOCUMENT_FILE_KINDS.map((k) => (
              <Checkbox
                key={k}
                label={FILE_KIND_LABELS[k]}
                checked={kinds.includes(k)}
                disabled={!editable}
                onChange={(e) => update((x) => (x.fileKinds = e.target.checked ? DOCUMENT_FILE_KINDS.filter((y) => y === k || (x.fileKinds ?? []).includes(y)) : (x.fileKinds ?? []).filter((y) => y !== k)))}
              />
            ))}
          </div>
          {err('fileKinds') ? <p id={`${id}-kinds-error`} className="mt-1 text-[13px] text-danger">{err('fileKinds')}</p> : null}
        </fieldset>
        <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
          <Field id={`${id}-maxFiles`} label="حداکثر تعداد" error={err('maxFiles')}>
            <Input id={`${id}-maxFiles`} inputMode="numeric" defaultValue={toPersianDigits(String(f.maxFiles ?? 1))} onChange={(e) => update((x) => (x.maxFiles = numOrUndef(e.target.value) ?? 1))} disabled={!editable} aria-invalid={!!err('maxFiles') || undefined} />
          </Field>
          <Field id={`${id}-maxSizeMb`} label="حجم هر فایل (مگابایت)" hint={`حداکثر ${toPersianDigits(String(MAX_UPLOAD_MB))}`} error={err('maxSizeMb')}>
            <Input id={`${id}-maxSizeMb`} inputMode="numeric" defaultValue={toPersianDigits(String(f.maxSizeMb ?? DEFAULT_UPLOAD_MB))} onChange={(e) => update((x) => (x.maxSizeMb = numOrUndef(e.target.value) ?? DEFAULT_UPLOAD_MB))} disabled={!editable} aria-invalid={!!err('maxSizeMb') || undefined} />
          </Field>
        </div>
      </div>
    );
  }
  if (f.type === 'score') {
    return (
      <Field id={`${id}-weight`} label="وزن" hint="سهم این معیار در میانگین وزنی. معیار با وزن ۲، دو برابر معیار با وزن ۱ اثر دارد." error={err('weight')} className="sm:max-w-sm">
        <Input
          id={`${id}-weight`}
          inputMode="decimal"
          defaultValue={toPersianDigits(String(f.weight ?? 1))}
          onChange={(e) => update((x) => (x.weight = numOrUndef(e.target.value) ?? 0))}
          disabled={!editable}
          aria-invalid={!!err('weight') || undefined}
          className="max-w-32"
        />
      </Field>
    );
  }
  return null;
}
