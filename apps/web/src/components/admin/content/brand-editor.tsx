'use client';

import { BRAND_LOGO_MAX_MB, safeBrandLogoUrl, DARK_LOGO_SLOTS, type BrandLogoVariant, type BrandLogoSlot, BRAND_FONT_MAX_MB, BRAND_FONT_WEIGHTS, staticBrandFontWeights, type BrandFontWeight, BRAND_FONTS, CUSTOM_BRAND_FONT, BRAND_PAIRS, brandInputSchema, contrastRatio, DEFAULT_BRAND_TOKENS, MIN_CONTRAST, type BrandInput, type BrandSettingsView } from '@radar/contracts';
import { Alert, Button, Card, Field, Input, Select, cn } from '@radar/ui';
import { Check, ImageOff, RotateCcw, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { api, apiUpload, type ClientApiError } from '@/lib/client-api';
import { formatSince, toPersianDigits } from '@/lib/format';

const COLORS: { key: keyof BrandInput; label: string; role: string }[] = [
  { key: 'primary', label: 'رنگ اصلی', role: 'حالت فعال، نشانگرهای پیشرفت و نمودارها' },
  { key: 'primaryText', label: 'متن روی رنگ اصلی', role: 'متن و آیکون روی رنگ اصلی' },
  { key: 'link', label: 'پیوند', role: 'پیوندها و متن آبی' },
  { key: 'accent', label: 'رنگ تأکیدی', role: 'دکمه‌های اصلی، برچسب‌های تأکیدی و مقایسه در نمودار' },
  { key: 'accentText', label: 'متن روی رنگ تأکیدی', role: 'متن دکمه‌های اصلی و برچسب‌های تأکیدی' },
  { key: 'ink', label: 'متن', role: 'متن و آیکون‌ها' },
  { key: 'background', label: 'زمینه', role: 'زمینه‌ی صفحه‌ها در حالت روشن' },
];
const LOGOS: { key: BrandLogoVariant; label: string; use: string }[] = [
  { key: 'horizontal', label: 'افقی', use: 'سربرگ سایت و پنل‌ها' },
  { key: 'vertical', label: 'عمودی', use: 'ورود و ثبت‌نام' },
  { key: 'logotype', label: 'نوشتاری', use: 'فوتر' },
  { key: 'symbol', label: 'نشانه', use: 'آیکون مرورگر، منوی جمع‌شده' },
];

const pick = (t: BrandSettingsView['tokens']): BrandInput => ({
  name: t.name,
  tagline: t.tagline,
  primary: t.primary,
  primaryText: t.primaryText,
  link: t.link,
  accent: t.accent,
  accentText: t.accentText,
  ink: t.ink,
  background: t.background,
  fontFamily: (BRAND_FONTS as readonly string[]).includes(t.fontFamily) ? (t.fontFamily as BrandInput['fontFamily']) : 'Vazirmatn',
});
const FONT_WEIGHT_LABELS: Record<BrandFontWeight, string> = {
  '100': 'Thin', '200': 'Extra Light', '300': 'Light', '400': 'Regular', '500': 'Medium',
  '600': 'SemiBold', '700': 'Bold', '800': 'ExtraBold', '900': 'Black',
};
const HEX = /^#[0-9a-fA-F]{6}$/;
const ratio = (a: string, b: string) => (HEX.test(a) && HEX.test(b) ? contrastRatio(a, b) : null);

/**
 * Global visual identity (Admin spec §7.4). Colours apply to every section of the platform at once;
 * a pair that people could not read is refused here and by the server. Logo files are never edited.
 */
export function BrandEditor({ view, canEdit }: { view: BrandSettingsView; canEdit: boolean }) {
  const router = useRouter();
  const [assetView, setAssetView] = useState<BrandSettingsView | null>(null);
  const activeView = assetView && (assetView.updatedAt ?? '') >= (view.updatedAt ?? '') ? assetView : view;
  const initial = useMemo(() => pick(activeView.tokens), [activeView]);
  const [b, setB] = useState<BrandInput>(initial);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  // File input change events can be lost before React attaches its handlers.
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const [fontFile, setFontFile] = useState<File | null>(null);
  const [fontInputKey, setFontInputKey] = useState(0);
  const [variable, setVariable] = useState(view.tokens.customFont?.variable ?? false);
  const [weight, setWeight] = useState<BrandFontWeight>('400');
  const [resetFamily, setResetFamily] = useState(false);
  const customFont = activeView.tokens.customFont;
  const fontWeights = customFont ? staticBrandFontWeights(customFont) : {};
  const [fontError, setFontError] = useState<string | null>(null);
  const [logoFiles, setLogoFiles] = useState<Partial<Record<BrandLogoSlot, File>>>({});
  const [logoError, setLogoError] = useState<string | null>(null);
  const dirty = JSON.stringify(b) !== JSON.stringify(initial);
  const def = pick(DEFAULT_BRAND_TOKENS);
  const isDefault = JSON.stringify(b) === JSON.stringify(def);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = (k: keyof BrandInput, v: string) => {
    setB((x) => ({ ...x, [k]: v }));
    setSaved(false);
  };
  const checks = BRAND_PAIRS.map((p) => ({ ...p, ratio: ratio(b[p.fg] as string, b[p.bg] as string) }));
  const failing = checks.filter((c) => c.ratio === null || c.ratio < MIN_CONTRAST);

  async function save() {
    setError(null);
    const parsed = brandInputSchema.safeParse(b);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
      setErrors(e);
      setError('چند فیلد را باید درست کنید.');
      return;
    }
    if (failing.length) {
      setError('چند رنگ با هم کنتراست کافی ندارند؛ بخش «خوانایی» را ببینید.');
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = await api<BrandSettingsView>(`/admin/content/brand`, { method: 'PUT', body: { brand: parsed.data, expectedUpdatedAt: activeView.updatedAt } });
      setAssetView(result);
      setB(pick(result.tokens));
      setSaved(true);
      // The new tokens are written into every page's <head>; reload so this page uses them too.
      router.refresh();
    } catch (err) {
      const x = err as ClientApiError;
      setError(x.status === 409 ? 'هویت بصری در این فاصله تغییر کرده است. صفحه را دوباره باز کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadFont() {
    if (!fontFile || dirty || busy) return;
    if (fontFile.size > BRAND_FONT_MAX_MB * 1024 * 1024 || !fontFile.size) {
      setFontError('حجم فایل قلم باید حداکثر ۲ مگابایت باشد.');
      return;
    }
    if (customFont && (customFont.variable !== variable || resetFamily) && !window.confirm('مجموعه وزن‌های قلم فعلی جایگزین می‌شود. ادامه می‌دهید؟')) return;
    setFontError(null);
    setError(null);
    setBusy(true);
    try {
      const q = new URLSearchParams({ name: fontFile.name, variable: String(variable), weight, reset: String(resetFamily), expectedUpdatedAt: activeView.updatedAt ?? 'none' });
      const result = await apiUpload<BrandSettingsView>(`/admin/content/brand/font?${q}`, fontFile);
      setAssetView(result);
      setB(pick(result.tokens));
      setFontFile(null);
      setFontInputKey((key) => key + 1);
      setResetFamily(false);
      setSaved(true);
      router.refresh();
    } catch (err) {
      const x = err as ClientApiError;
      setFontError(x.status === 409 ? 'هویت بصری تغییر کرده است. صفحه را دوباره باز کنید.' : x.message);
    } finally { setBusy(false); }
  }

  async function changeLogo(slot: BrandLogoSlot, remove = false) {
    if (busy || dirty || !canEdit) return;
    const file = logoFiles[slot];
    if (!remove && (!file || !file.size || file.size > BRAND_LOGO_MAX_MB * 1024 * 1024)) {
      setLogoError('فایل لوگو را انتخاب کنید؛ حداکثر ۲ مگابایت.');
      return;
    }
    setBusy(true);
    setLogoError(null);
    setError(null);
    try {
      const q = new URLSearchParams({ expectedUpdatedAt: activeView.updatedAt ?? 'none' });
      if (file && !remove) q.set('name', file.name);
      const endpoint = `/admin/content/brand/logo/${slot}?${q}`;
      const result = remove ? await api<BrandSettingsView>(endpoint, { method: 'DELETE' }) :
        await apiUpload<BrandSettingsView>(endpoint, file!);
      setAssetView(result);
      setB(pick(result.tokens));
      setLogoFiles((prev) => ({ ...prev, [slot]: undefined }));
      setSaved(true);
      router.refresh();
    } catch (err) {
      const x = err as ClientApiError;
      setLogoError(x.status === 409 ? 'هویت بصری تغییر کرده است. صفحه را دوباره باز کنید.' : x.message);
    } finally { setBusy(false); }
  }

  const disabled = !ready || !canEdit || busy;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <form
        noValidate
        className="min-w-0 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) void save();
        }}
      >
        {!canEdit ? <Alert tone="info" title="فقط دیدن">تغییر هویت بصری مجوز جداگانه‌ی «تغییر هویت بصری» لازم دارد.</Alert> : null}
        <Card className="space-y-4 p-5 md:p-6">
          <h2 className="text-lg font-semibold">نام و شعار</h2>
          <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
            <Field id="brand-name" label="نام" error={errors.name}>
              <Input id="brand-name" value={b.name} disabled={disabled} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field id="brand-tagline" label="شعار" error={errors.tagline} hint="کنار لوگو و در عنوان صفحه‌ها.">
              <Input id="brand-tagline" value={b.tagline} disabled={disabled} onChange={(e) => set('tagline', e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card className="p-5 md:p-6">
          <h2 className="text-lg font-semibold">رنگ‌ها</h2>
          <p className="mt-1 text-sm text-muted">هر رنگ یک نقش دارد و در همه‌ی بخش‌ها، از سایت تا پنل‌ها، یک‌جا عوض می‌شود. حالت تیره از همین رنگ‌ها ساخته می‌شود.</p>
          <ul className="mt-5 divide-y divide-border">
            {COLORS.map((c) => {
              const v = b[c.key] as string;
              const id = `brand-${c.key}`;
              return (
                <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                  <label htmlFor={id} className="min-w-0">
                    <span className="block font-medium text-text-strong">{c.label}</span>
                    <span className="block text-xs text-muted">{c.role}</span>
                    {errors[c.key] ? <span className="block text-[13px] text-danger">{errors[c.key]}</span> : null}
                  </label>
                  <div className="flex items-center gap-2" dir="ltr">
                    <input
                      type="color"
                      aria-label={`انتخاب ${c.label}`}
                      value={HEX.test(v) ? v.toLowerCase() : '#000000'}
                      disabled={disabled}
                      onChange={(e) => set(c.key, e.target.value.toUpperCase())}
                      className="size-11 shrink-0 cursor-pointer rounded-control border border-border-strong bg-surface p-1 disabled:cursor-not-allowed"
                    />
                    <Input id={id} value={v} disabled={disabled} onChange={(e) => set(c.key, e.target.value.trim())} className="w-28 font-mono text-sm uppercase sm:w-full" aria-invalid={!HEX.test(v) || undefined} maxLength={7} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-5 md:p-6">
          <h2 className="text-lg font-semibold">قلم</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-[240px_minmax(0,1fr)] sm:items-end">
            <Field id="brand-font" label="قلم همه‌ی صفحه‌ها">
              <Select id="brand-font" value={b.fontFamily} disabled={disabled} onChange={(e) => set('fontFamily', e.target.value)}>
                {BRAND_FONTS.filter((f) => f !== CUSTOM_BRAND_FONT || !!activeView.tokens.customFont || b.fontFamily === CUSTOM_BRAND_FONT).map((f) => <option key={f} value={f}>{f === 'Vazirmatn' ? 'وزیرمتن (Vazirmatn)' : activeView.tokens.customFont?.name ?? 'قلم سفارشی'}</option>)}
              </Select>
            </Field>
            <p className="text-xs leading-6 text-muted">قلم سفارشی روی همه‌ی بخش‌های رادار اعمال می‌شود. از قلمی استفاده کنید که مجوز استفاده در وب دارد.</p>
          </div>
          {canEdit ? (
            <div className="mt-5 space-y-3 border-t border-border pt-5">
              <Field id="brand-font-file" label="فایل قلم سفارشی" hint="WOFF2، WOFF، TTF یا OTF؛ حداکثر ۲ مگابایت.">
                <Input key={fontInputKey} id="brand-font-file" type="file" accept=".woff2,.woff,.ttf,.otf" disabled={disabled || dirty} onChange={(event) => { setFontFile(event.target.files?.[0] ?? null); setFontError(null); }} />
              </Field>
              {fontFile ? <p className="break-all text-sm text-muted" dir="auto">{fontFile.name}</p> : null}
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={variable} disabled={disabled || dirty} onChange={(event) => setVariable(event.target.checked)} />
                قلم متغیر (Variable) با چند وزن در یک فایل
              </label>
              {variable ? <p className="text-xs leading-6 text-muted">فقط اگر فایل واقعاً Variable و دارای محور وزن است، این گزینه را فعال کنید.</p> : (
                <Field id="brand-font-weight" label="وزن فایل" hint="برای فایل‌های جداگانه، وزن هر فایل را انتخاب و آن را جداگانه بارگذاری کنید. بارگذاری مجدد همان وزن، فایل قبلی آن را جایگزین می‌کند.">
                  <Select id="brand-font-weight" value={weight} disabled={disabled || dirty} onChange={(event) => setWeight(event.target.value as BrandFontWeight)}>
                    {BRAND_FONT_WEIGHTS.map(w => <option key={w} value={w}>{FONT_WEIGHT_LABELS[w]} — {w}</option>)}
                  </Select>
                </Field>
              )}
              {!variable && customFont && !customFont.variable ? <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={resetFamily} disabled={disabled || dirty} onChange={(event) => setResetFamily(event.target.checked)} />
                شروع خانواده قلم جدید (جایگزینی وزن‌های قبلی)
              </label> : null}
              {dirty ? <p className="text-xs text-muted">ابتدا تغییرات فعلی را ذخیره کنید.</p> : null}
              {fontError ? <p role="alert" className="text-sm text-danger">{fontError}</p> : null}
              <Button type="button" variant="secondary" disabled={disabled || dirty || !fontFile} onClick={() => void uploadFont()}>بارگذاری و اعمال قلم</Button>
              {customFont ? <div className="space-y-2 rounded-control border border-border bg-surface-2/50 p-3">
                <p className="text-sm font-medium">وزن‌های بارگذاری‌شده</p>
                {customFont.variable ? <p className="break-all text-xs text-muted" dir="auto">{customFont.name} · Variable</p> :
                  <ul className="space-y-1">
                    {BRAND_FONT_WEIGHTS.filter(w => fontWeights[w]).map(w => <li key={w} className="flex items-center justify-between gap-3 text-xs">
                      <span className="shrink-0 text-muted" dir="ltr">{FONT_WEIGHT_LABELS[w]} {w}</span>
                      <span className="min-w-0 truncate" dir="auto" title={fontWeights[w]!.name}>{fontWeights[w]!.name}</span>
                    </li>)}
                  </ul>}
                <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-2" style={{ fontFamily: "'RadarCustom','Vazirmatn Variable',Tahoma,sans-serif" }}>
                  {[400, 500, 700].map(w => <span key={w} className="text-sm" style={{ fontWeight: w }}>رادار {w}</span>)}
                </div>
              </div> : null}
            </div>
          ) : null}
        </Card>

        <Card className="p-5 md:p-6">
          <h2 className="text-lg font-semibold">لوگوها</h2>
          <p className="mt-1 text-sm text-muted">فایل رسمی هر جایگاه را بارگذاری کنید؛ بدون تغییر رنگ یا برش. SVG ساده، PNG، JPEG یا WebP؛ حداکثر ۲ مگابایت. برای SVG از مسیرهای برداری و بدون استایل یا منابع خارجی استفاده کنید.</p>
          {dirty && canEdit ? <p className="mt-2 text-xs text-muted">ابتدا تغییرات فعلی را ذخیره کنید.</p> : null}
          {logoError ? <p role="alert" className="mt-2 text-sm text-danger">{logoError}</p> : null}
          <p className="mt-2 text-sm leading-7 text-muted">اگر برای یک جایگاه فقط یک فایل بگذارید، همان لوگو در هر دو حالت نمایش داده می‌شود.</p>
          <div className="mt-5 space-y-6">
            {LOGOS.map((l) => (
              <section key={l.key} aria-labelledby={`logo-title-${l.key}`} className="space-y-3">
                <h3 id={`logo-title-${l.key}`} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{`لوگوی ${l.label}`}</span>
                  <span className="text-xs font-normal text-muted">{l.use}</span>
                </h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {[l.key, DARK_LOGO_SLOTS[l.key]].map((slot) => {
                    const dark = slot !== l.key;
                    const mode = dark ? 'تیره' : 'روشن';
                    const url = safeBrandLogoUrl(activeView.tokens.logo[slot]);
                    const other = safeBrandLogoUrl(activeView.tokens.logo[dark ? l.key : DARK_LOGO_SLOTS[l.key]]);
                    const preview = url ?? other;
                    return (
                      <li key={slot} className="min-w-0 space-y-3 rounded-control border border-border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="text-sm font-medium text-text-strong">{`حالت ${mode}`}</span>
                          {!url && other ? <span className="text-xs text-muted">{dark ? 'از نسخه‌ی روشن' : 'از نسخه‌ی تیره'}</span> : null}
                        </div>
                        <div className={cn('grid h-24 place-items-center rounded-control border border-border p-3', dark ? 'bg-zinc-900 text-zinc-400' : 'bg-white text-zinc-500')}>
                          {preview ? <img src={preview} alt={`پیش‌نمایش لوگوی ${l.label} در حالت ${mode}`} className="h-full max-h-[70px] w-full min-w-0 object-contain" /> : <ImageOff className="size-5" aria-hidden />}
                        </div>
                        {canEdit ? <>
                          <Field id={`logo-${slot}`} label={`فایل لوگوی ${l.label} در حالت ${mode}`}>
                            <Input key={url ?? slot} id={`logo-${slot}`} type="file" accept=".svg,.png,.jpg,.jpeg,.webp" disabled={disabled || dirty} onChange={(event) => {
                              setLogoFiles((prev) => ({ ...prev, [slot]: event.target.files?.[0] }));
                              setLogoError(null);
                            }} />
                          </Field>
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" size="sm" variant="secondary" disabled={disabled || dirty || !logoFiles[slot]} aria-label={`${url ? 'جایگزینی لوگو' : 'بارگذاری لوگو'}ی ${l.label} حالت ${mode}`} onClick={() => void changeLogo(slot)}>{url ? 'جایگزینی لوگو' : 'بارگذاری لوگو'}</Button>
                            {url ? <Button type="button" size="sm" variant="ghost" disabled={disabled || dirty} aria-label={`حذف لوگوی ${l.label} حالت ${mode}`} onClick={() => { if (window.confirm(`لوگوی ${l.label} حالت ${mode} حذف شود؟`)) void changeLogo(slot, true); }}>حذف لوگو</Button> : null}
                          </div>
                        </> : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </Card>

        {canEdit ? (
          <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-card md:border md:px-5">
            <div className={cn('text-sm', error ? 'text-danger' : 'text-muted')} role="status" aria-live="polite">
              {error ?? (saved ? <span className="text-success">ذخیره شد و همه‌ی بخش‌ها با این تنظیمات نشان داده می‌شوند.</span> : dirty ? 'تغییرات ذخیره نشده‌اند.' : activeView.updatedBy ? `آخرین تغییر: ${activeView.updatedBy.fullName}، ${formatSince(new Date(activeView.updatedAt!))}` : 'رنگ‌های برندبوک.')}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" disabled={isDefault} onClick={() => { setB(def); setSaved(false); }}>
                <RotateCcw aria-hidden /> رنگ‌های برندبوک
              </Button>
              <Button type="submit" loading={busy} disabled={!dirty}>ذخیره برای همه</Button>
            </div>
          </div>
        ) : null}
      </form>

      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <Card className="p-5">
          <h2 className="font-semibold">پیش‌نمایش</h2>
          <div className="mt-4 overflow-hidden rounded-card border border-border" style={{ background: HEX.test(b.background) ? b.background : undefined, color: HEX.test(b.ink) ? b.ink : undefined, fontFamily: b.fontFamily === CUSTOM_BRAND_FONT ? "'RadarCustom','Vazirmatn Variable',Tahoma,sans-serif" : "'Vazirmatn Variable',Tahoma,sans-serif" }} aria-hidden>
            <div className="flex items-center justify-between border-b border-black/10 px-4 py-3">
              <div>
                <div className="text-[15px] font-bold">{b.name || '—'}</div>
                <div className="text-[11px] opacity-70">{b.tagline}</div>
              </div>
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ background: b.accent, color: b.accentText }}>تازه</span>
            </div>
            <div className="space-y-3 px-4 py-5">
              <div className="text-lg font-bold leading-snug">صادرات را جدی شروع کنید</div>
              <p className="text-[13px] leading-6 opacity-80">
                متن نمونه برای دیدن رنگ متن روی زمینه، با یک <span className="font-semibold underline" style={{ color: b.link }}>پیوند نمونه</span> در میان آن.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="inline-flex h-10 items-center rounded-[10px] px-4 text-sm font-semibold" style={{ background: b.accent, color: b.accentText }}>ثبت‌نام شرکت</span>
                <span className="inline-flex h-10 items-center rounded-[10px] border border-black/15 bg-white/60 px-4 text-sm font-semibold">برنامه‌ها</span>
              </div>
              <div className="flex h-16 items-end gap-1.5 pt-2">
                {[40, 65, 50, 85, 70].map((h, i) => (
                  <span key={i} className="flex-1 rounded-t-[4px]" style={{ height: `${h}%`, background: i === 3 ? b.accent : b.primary }} />
                ))}
              </div>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">خوانایی</h2>
          <p className="mt-1 text-xs text-muted">{`هر جفت دست‌کم ${toPersianDigits('4.5')}:۱ (استاندارد WCAG AA).`}</p>
          <ul className="mt-3 space-y-2.5">
            {checks.map((c) => {
              const ok = c.ratio !== null && c.ratio >= MIN_CONTRAST;
              return (
                <li key={c.key} className="flex items-center gap-3 text-sm">
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', ok ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
                    {ok ? <Check className="size-3.5" aria-hidden /> : <TriangleAlert className="size-3.5" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">{c.label}</span>
                  <span className={cn('tabular text-xs', ok ? 'text-muted' : 'font-semibold text-danger')}>
                    {c.ratio === null ? '—' : `${toPersianDigits(c.ratio.toFixed(2))}:۱`}
                    <span className="sr-only">{ok ? ' (خوانا)' : ' (کم)'}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </aside>
    </div>
  );
}
