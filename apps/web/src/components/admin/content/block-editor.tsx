'use client';

import {
  CONTENT_BLOCK_META,
  homeContentSchema,
  OFFERING_ICONS,
  PAGE_BLOCKS,
  type ContentBlockDetail,
  type ContentBlockKey,
  type HomeContent,
  type OfferingIcon,
} from '@radar/contracts';
import { Alert, Button, Card, Checkbox, Field, Input, Select, Textarea, cn } from '@radar/ui';
import { ArrowDown, ArrowUp, ExternalLink, FileText, Globe, GraduationCap, Handshake, Network, Plus, Trash2, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FeaturedImageField, uploadFeaturedImage, type FeaturedImageSelection } from '@/components/admin/featured-image-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatNumber, toPersianDigits } from '@/lib/format';
import { pageEditHref } from './bits';

type Path = (string | number)[];
type Doc = Record<string, unknown>;

const ICONS: Record<OfferingIcon, { Icon: LucideIcon; label: string }> = {
  'graduation-cap': { Icon: GraduationCap, label: 'آموزش' },
  users: { Icon: Users, label: 'افراد' },
  handshake: { Icon: Handshake, label: 'همکاری' },
  network: { Icon: Network, label: 'شبکه' },
  'file-text': { Icon: FileText, label: 'سند' },
  globe: { Icon: Globe, label: 'جهان' },
};

const getIn = (doc: unknown, path: Path): unknown => path.reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string | number, unknown>)[k]), doc);
function setIn<T>(doc: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [k, ...rest] = path;
  const copy = (Array.isArray(doc) ? [...doc] : { ...(doc as object) }) as Record<string | number, unknown>;
  copy[k!] = setIn(copy[k!], rest, value);
  return copy as T;
}
const pid = (path: Path) => `f-${path.join('-')}`;

const Ctx = createContext<{ doc: Doc; set: (path: Path, v: unknown) => void; errors: Record<string, string>; disabled: boolean } | null>(null);
const useDoc = () => useContext(Ctx)!;

/** A text field bound to a path. `nullable`: empty means "not set" (stored as null). */
function TextF({ path, label, max, rows, hint, nullable, ltr }: { path: Path; label: string; max: number; rows?: number; hint?: string; nullable?: boolean; ltr?: boolean }) {
  const { doc, set, errors, disabled } = useDoc();
  const value = (getIn(doc, path) as string | null) ?? '';
  const id = pid(path);
  const err = errors[path.join('.')];
  const count = `${toPersianDigits(String(value.length))} از ${toPersianDigits(String(max))}`;
  const onChange = (v: string) => set(path, nullable && v.trim() === '' ? null : v);
  return (
    <Field id={id} label={label} optional={nullable} error={err} hint={hint ? `${hint} ${count}` : count}>
      {rows ? (
        <Textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-invalid={!!err || undefined} aria-describedby={`${id}-${err ? 'error' : 'hint'}`} dir={ltr ? 'ltr' : undefined} />
      ) : (
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-invalid={!!err || undefined} aria-describedby={`${id}-${err ? 'error' : 'hint'}`} dir={ltr ? 'ltr' : undefined} className={ltr ? 'text-left' : undefined} />
      )}
    </Field>
  );
}

function LinkF({ path, label, nullable }: { path: Path; label: string; nullable?: boolean }) {
  return <TextF path={path} label={label} max={300} nullable={nullable} ltr hint="مسیر داخلی مثل /programs یا پیوند https://." />;
}

function IconF({ path }: { path: Path }) {
  const { doc, set, disabled } = useDoc();
  const value = getIn(doc, path) as OfferingIcon;
  const id = pid(path);
  const { Icon } = ICONS[value] ?? ICONS.globe;
  return (
    <Field id={id} label="آیکون">
      <div className="flex items-center gap-2">
        <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
        <Select id={id} value={value} onChange={(e) => set(path, e.target.value)} disabled={disabled}>
          {OFFERING_ICONS.map((i) => <option key={i} value={i}>{ICONS[i].label}</option>)}
        </Select>
      </div>
    </Field>
  );
}

function CtaF({ path, label, optional }: { path: Path; label: string; optional?: boolean }) {
  const { doc, set, disabled } = useDoc();
  const value = getIn(doc, path) as { label: string; href: string } | null;
  return (
    <fieldset className="space-y-3 rounded-control border border-border p-4">
      <legend className="px-1 text-sm font-medium text-text-strong">{label}</legend>
      {optional ? (
        <Checkbox label="این دکمه نشان داده شود" checked={!!value} disabled={disabled} onChange={(e) => set(path, e.target.checked ? { label: '', href: '/' } : null)} />
      ) : null}
      {value ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextF path={[...path, 'label']} label="متن دکمه" max={40} />
          <LinkF path={[...path, 'href']} label="پیوند" />
        </div>
      ) : null}
    </fieldset>
  );
}

/** A repeatable group: add, remove and move items, within the schema's min and max. */
function ListF({ path, title, itemLabel, min, max, make, children }: { path: Path; title: string; itemLabel: string; min: number; max: number; make: () => unknown; children: (p: Path, i: number) => ReactNode }) {
  const { doc, set, errors, disabled } = useDoc();
  const items = (getIn(doc, path) as unknown[]) ?? [];
  const move = (i: number, d: number) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set(path, next);
  };
  const err = errors[path.join('.')];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <span className="text-xs text-muted">{`${formatNumber(items.length)} از حداکثر ${formatNumber(max)}`}</span>
      </div>
      {err ? <p className="text-[13px] text-danger">{err}</p> : null}
      <ol className="space-y-3">
        {items.map((_, i) => (
          <li key={i} className="rounded-control border border-border bg-surface-2/40 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-muted">{`${itemLabel} ${formatNumber(i + 1)}`}</span>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant="ghost" disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label={`بردن ${itemLabel} ${formatNumber(i + 1)} به بالا`}><ArrowUp aria-hidden /></Button>
                <Button type="button" size="sm" variant="ghost" disabled={disabled || i === items.length - 1} onClick={() => move(i, 1)} aria-label={`بردن ${itemLabel} ${formatNumber(i + 1)} به پایین`}><ArrowDown aria-hidden /></Button>
                <Button type="button" size="sm" variant="ghost" className="text-danger" disabled={disabled || items.length <= min} onClick={() => set(path, items.filter((__, j) => j !== i))} aria-label={`حذف ${itemLabel} ${formatNumber(i + 1)}`}><Trash2 aria-hidden /></Button>
              </div>
            </div>
            <div className="space-y-4">{children([...path, i], i)}</div>
          </li>
        ))}
      </ol>
      <Button type="button" variant="secondary" size="sm" disabled={disabled || items.length >= max} onClick={() => set(path, [...items, make()])}>
        <Plus aria-hidden /> {`افزودن ${itemLabel}`}
      </Button>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="p-5 md:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      <div className="mt-5 space-y-4">{children}</div>
    </Card>
  );
}

function Seo() {
  return (
    <Section title="سئو" description="عنوان و توضیحی که موتورهای جست‌وجو و پیش‌نمایش پیوندها نشان می‌دهند.">
      <TextF path={['seo', 'title']} label="عنوان صفحه" max={70} />
      <TextF path={['seo', 'description']} label="توضیح کوتاه" max={170} rows={2} />
    </Section>
  );
}

type JourneyFiles = Partial<Record<'desktopFileId' | 'mobileFileId', FeaturedImageSelection>>;

function JourneyFields({ files, change }: { files: JourneyFiles; change: (key: keyof JourneyFiles, file: FeaturedImageSelection) => void }) {
  const { doc, disabled, errors } = useDoc();
  const current = doc.journey as HomeContent['journey'];
  const hasDesktop = files.desktopFileId === undefined ? !!current.desktopFileId : !!files.desktopFileId;
  return (
    <>
      <FeaturedImageField id="journey-desktop" label="تصویر اصلی نقشهٔ راه" scope="content"
        currentId={current.desktopFileId} selection={files.desktopFileId} disabled={disabled}
        onChange={(file) => change('desktopFileId', file)} />
      {errors['journey.desktopFileId'] ? <p role="alert" className="text-sm text-danger">{errors['journey.desktopFileId']}</p> : null}
      {hasDesktop ? (
        <>
          <FeaturedImageField id="journey-mobile" label="تصویر موبایل نقشهٔ راه" scope="content"
            currentId={current.mobileFileId} selection={files.mobileFileId} disabled={disabled}
            onChange={(file) => change('mobileFileId', file)} />
          <TextF path={['journey', 'alt']} label="متن جایگزین تصویر" max={600} rows={3} hint="مراحل نقشه را به‌ترتیب بنویسید. این متن برای هر دو تصویر استفاده می‌شود." />
        </>
      ) : null}
    </>
  );
}

const FORMS: Record<ContentBlockKey, (journeyFields: ReactNode) => ReactNode> = {
  home: (journeyFields) => (
    <>
      <Section title="بالای صفحه" description="اولین چیزی که بازدیدکننده می‌بیند.">
        <TextF path={['hero', 'badge']} label="برچسب کوچک بالای عنوان" max={60} nullable hint="خالی بماند، برچسب برنامه‌ی باز نشان داده می‌شود." />
        <TextF path={['hero', 'title']} label="عنوان" max={80} />
        <TextF path={['hero', 'subtitle']} label="متن زیر عنوان" max={260} rows={3} />
        <CtaF path={['hero', 'primaryCta']} label="دکمه‌ی اصلی" />
        <CtaF path={['hero', 'secondaryCta']} label="دکمه‌ی دوم" optional />
      </Section>
      <Section title="آن‌چه رادار می‌دهد">
        <TextF path={['offerings', 'title']} label="عنوان بخش" max={60} />
        <ListF path={['offerings', 'items']} title="کارت‌ها" itemLabel="کارت" min={2} max={6} make={() => ({ icon: 'globe', title: '', text: '' })}>
          {(p) => (
            <>
              <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
                <IconF path={[...p, 'icon']} />
                <TextF path={[...p, 'title']} label="عنوان" max={50} />
              </div>
              <TextF path={[...p, 'text']} label="متن" max={180} rows={2} />
            </>
          )}
        </ListF>
      </Section>
      <Section title="نقشهٔ راه" description="بدون تصویر، طرح چهارمرحله‌ای رادار نمایش داده می‌شود. در صورت انتخاب تصویر اصلی، می‌توانید نسخهٔ عمودی همان مسیر را هم برای موبایل بگذارید.">
        <TextF path={['journey', 'title']} label="عنوان بخش" max={60} />
        {journeyFields}
      </Section>
      <Section title="برنامه‌ها و سؤالات" description="کارت‌های برنامه‌ها فعلاً در صفحهٔ اصلی نمایش داده نمی‌شوند. تنظیمات برای نمایش دوباره محفوظ‌اند.">
        <TextF path={['programs', 'title']} label="عنوان بخش برنامه‌ها" max={60} />
        <TextF path={['programs', 'empty']} label="متن وقتی برنامه‌ی بازی نیست" max={160} rows={2} />
        <TextF path={['faq', 'title']} label="عنوان بخش سؤالات" max={60} />
        <TextF path={['faq', 'subtitle']} label="متن زیر عنوان سؤالات" max={200} nullable />
      </Section>
      <Section title="دعوت پایانی">
        <TextF path={['closing', 'title']} label="عنوان" max={80} />
        <TextF path={['closing', 'text']} label="متن" max={220} rows={2} />
        <CtaF path={['closing', 'cta']} label="دکمه" />
      </Section>
      <Seo />
    </>
  ),
  about: () => (
    <>
      <Section title="معرفی">
        <TextF path={['lead']} label="پاراگراف آغاز صفحه" max={320} rows={3} />
      </Section>
      <Section title="بخش‌ها" description="متن هر بخش: خط خالی پاراگراف تازه، «## » میان‌تیتر و «- » فهرست.">
        <ListF path={['sections']} title="بخش‌های صفحه" itemLabel="بخش" min={1} max={8} make={() => ({ title: '', body: '' })}>
          {(p) => (
            <>
              <TextF path={[...p, 'title']} label="عنوان" max={80} />
              <TextF path={[...p, 'body']} label="متن" max={2000} rows={6} />
            </>
          )}
        </ListF>
      </Section>
      <Seo />
    </>
  ),
  services: () => (
    <>
      <Section title="معرفی">
        <TextF path={['lead']} label="پاراگراف آغاز صفحه" max={320} rows={3} />
      </Section>
      <Section title="خدمات">
        <ListF path={['items']} title="فهرست خدمات" itemLabel="خدمت" min={1} max={12} make={() => ({ icon: 'globe', title: '', text: '', href: null })}>
          {(p) => (
            <>
              <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
                <IconF path={[...p, 'icon']} />
                <TextF path={[...p, 'title']} label="عنوان" max={60} />
              </div>
              <TextF path={[...p, 'text']} label="متن" max={320} rows={3} />
              <LinkF path={[...p, 'href']} label="پیوند «بیشتر»" nullable />
            </>
          )}
        </ListF>
      </Section>
      <Seo />
    </>
  ),
  contact: () => (
    <>
      <Section title="معرفی">
        <TextF path={['lead']} label="پاراگراف آغاز صفحه" max={320} rows={3} />
      </Section>
      <Section title="راه‌های تماس" description="فقط اطلاعات رسمی و تأییدشده. هر کدام خالی بماند، سایت «از تنظیمات سایت وارد می‌شود» نشان می‌دهد.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextF path={['phone']} label="تلفن" max={40} nullable ltr />
          <TextF path={['email']} label="ایمیل" max={120} nullable ltr />
        </div>
        <TextF path={['address']} label="نشانی" max={300} rows={2} nullable />
        <TextF path={['hours']} label="ساعت پاسخ‌گویی" max={120} nullable />
        <TextF path={['mapUrl']} label="پیوند نقشه" max={300} nullable ltr hint="فقط https://." />
      </Section>
      <Seo />
    </>
  ),
  site: () => (
    <Section title="فوتر" description="پایین همه‌ی صفحه‌های سایت.">
      <TextF path={['footerIntro']} label="معرفی کوتاه" max={240} rows={3} />
      <TextF path={['copyright']} label="متن حق نشر" max={120} />
    </Section>
  ),
};

const SCHEMAS = { home: homeContentSchema, ...PAGE_BLOCKS } as const;

/**
 * Editor of one versioned page block. Saving publishes a new version at once; older versions stay
 * and can be opened and published again.
 */
export function BlockEditor({ block, canManage, viewingVersion }: { block: ContentBlockDetail; canManage: boolean; viewingVersion: number | null }) {
  const router = useRouter();
  const initial = block.content as Doc;
  const [doc, setDoc] = useState<Doc>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<JourneyFiles>({});
  const dirty = useMemo(() => images.desktopFileId !== undefined || images.mobileFileId !== undefined || JSON.stringify(doc) !== JSON.stringify(initial), [doc, initial, images]);
  const meta = CONTENT_BLOCK_META[block.key];

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = (path: Path, v: unknown) => {
    setDoc((d) => setIn(d, path, v));
    setSaved(null);
  };

  function changeImage(key: keyof JourneyFiles, file: FeaturedImageSelection) {
    setSaved(null);
    if (key === 'desktopFileId' && file === null) {
      // Removing the base artwork also removes its mobile override from the next version.
      setImages({ desktopFileId: null, mobileFileId: null });
      setDoc((d) => setIn(d, ['journey'], { ...(d.journey as HomeContent['journey']), desktopFileId: null, mobileFileId: null, alt: null }));
    } else {
      setImages((previous) => ({ ...previous, [key]: file }));
    }
  }

  async function save() {
    if (busy || !canManage) return;
    setError(null);
    if (images.desktopFileId && !(doc.journey as HomeContent['journey']).alt?.trim()) {
      setErrors({ 'journey.alt': 'مراحل تصویر را برای کاربرانی که آن را نمی‌بینند بنویسید.' });
      setError('متن جایگزین نقشهٔ راه را تکمیل کنید.');
      document.getElementById(pid(['journey', 'alt']))?.focus();
      return;
    }
    const parsed = SCHEMAS[block.key].safeParse(doc);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[i.path.join('.')] ??= i.message;
      setErrors(e);
      setError('چند فیلد را باید درست کنید؛ کنار هر کدام نوشته شده است.');
      document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const content = parsed.data;
      if (block.key === 'home' && 'journey' in content) {
        for (const key of ['desktopFileId', 'mobileFileId'] as const) {
          const id = await uploadFeaturedImage(images[key], 'content');
          if (id !== undefined) content.journey[key] = id;
        }
      }
      const res = await api<{ version: number }>(`/content/${block.key}`, { method: 'PUT', body: { content, expectedVersion: block.version } });
      setSaved(res.version);
      router.replace(pageEditHref(block.key), { scroll: false });
      router.refresh();
    } catch (err) {
      const x = err as ClientApiError;
      setError(x.status === 409 ? 'این صفحه در این فاصله ویرایش شده است. صفحه را دوباره باز کنید تا آخرین نسخه را ببینید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Ctx.Provider value={{ doc, set, errors, disabled: !canManage || busy }}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="space-y-6"
      >
        {viewingVersion ? (
          <Alert tone="info" title={`در حال دیدن نسخه‌ی ${formatNumber(viewingVersion)}`}>
            با «انتشار» همین متن نسخه‌ی تازه‌ی صفحه می‌شود و نسخه‌ی فعلی هم در تاریخچه می‌ماند.{' '}
            <Link href={pageEditHref(block.key)} className="font-medium text-link hover:underline">بازگشت به نسخه‌ی فعلی</Link>
          </Alert>
        ) : null}
        {!canManage ? <Alert tone="info" title="فقط دیدن">اجازه‌ی ویرایش محتوای سایت را ندارید.</Alert> : null}
        {FORMS[block.key](<JourneyFields files={images} change={changeImage} />)}
        {canManage ? (
          <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-card md:border md:px-5">
            <div className={cn('min-w-0 text-sm', error ? 'text-danger' : 'text-muted')} role="status" aria-live="polite">
              {error ??
                (saved ? (
                  <span className="text-success">{`نسخه‌ی ${formatNumber(saved)} منتشر شد.`}</span>
                ) : dirty ? (
                  'تغییرات ذخیره نشده‌اند.'
                ) : (
                  'تغییری نیست.'
                ))}
            </div>
            <div className="flex gap-2">
              {meta.path && saved ? (
                <a href={meta.path} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-medium text-link hover:underline">
                  دیدن در سایت <ExternalLink className="size-3.5" aria-hidden />
                </a>
              ) : null}
              <Button type="submit" loading={busy} disabled={!dirty && !viewingVersion}>انتشار</Button>
            </div>
          </div>
        ) : null}
      </form>
    </Ctx.Provider>
  );
}
