'use client';

import {
  ARTICLE_TYPE_LABEL,
  ARTICLE_TYPES,
  CONTENT_STATUS_LABELS,
  CONTENT_STATUSES,
  articleInputSchema,
  isScheduled,
  tehranDayStart,
  tehranYmd,
  type AdminArticle,
  type ArticleInput,
  type ContentStatus,
} from '@radar/contracts';
import { Alert, Button, Card, Checkbox, Field, Input, Radio, Select, Textarea, cn } from '@radar/ui';
import { ExternalLink, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { RichText } from '@/components/site/rich-text';
import { JalaliDateField } from '@/components/admin/programs/jalali-date-field';
import { FeaturedImageField, uploadFeaturedImage, type FeaturedImageSelection } from '@/components/admin/featured-image-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDateTime, toPersianDigits } from '@/lib/format';
import { articleHref } from './bits';

type Errors = Record<string, string | undefined>;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = [0, 15, 30, 45];

const empty: ArticleInput = { type: 'news', title: '', slug: '', excerpt: '', body: '', tags: [], featured: false, status: 'draft', publishedAt: null };
const fromArticle = (a: AdminArticle): ArticleInput => ({ type: a.type, title: a.title, slug: a.slug, excerpt: a.excerpt, body: a.body, tags: a.tags, featured: a.featured, status: a.status, publishedAt: a.publishedAt });

/** Tehran wall clock ⇄ UTC instant (Iran has no daylight saving). */
function split(iso: string | null): { ymd: string; h: number; m: number } {
  const d = iso ? new Date(iso) : new Date();
  const ymd = tehranYmd(d);
  const mins = Math.round((d.getTime() - tehranDayStart(ymd).getTime()) / 60000);
  return { ymd, h: Math.floor(mins / 60), m: mins % 60 };
}
const join = (ymd: string, h: number, m: number) => new Date(tehranDayStart(ymd).getTime() + (h * 60 + m) * 60000).toISOString();

/** Writes and publishes a news item or blog post. Saving keeps the URL stable; the slug is the public address. */
export function ArticleEditor({ article, canManage }: { article: AdminArticle | null; canManage: boolean }) {
  const router = useRouter();
  const initial = useMemo(() => (article ? fromArticle(article) : empty), [article]);
  const [a, setA] = useState<ArticleInput>(initial);
  const [when, setWhen] = useState<'now' | 'later'>(article && isScheduled(article) ? 'later' : 'now');
  const [tag, setTag] = useState('');
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cover, setCover] = useState<FeaturedImageSelection>(undefined);
  const dirty = cover !== undefined || JSON.stringify(a) !== JSON.stringify(initial);
  const at = split(a.publishedAt);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const patch = (p: Partial<ArticleInput>) => {
    setA((x) => ({ ...x, ...p }));
    setNotice(null);
  };

  function setStatus(status: ContentStatus) {
    // Publishing "now" stamps the time at save; an earlier publication keeps its original time.
    patch({ status, publishedAt: status === 'published' ? (article?.status === 'published' ? article.publishedAt : null) : a.publishedAt });
    if (status === 'published' && !(article?.status === 'published')) setWhen('now');
  }

  function addTag() {
    const t = tag.trim().replace(/^#/, '');
    if (t && !a.tags.includes(t) && a.tags.length < 8) patch({ tags: [...a.tags, t] });
    setTag('');
  }

  async function save() {
    setError(null);
    const body: ArticleInput = {
      ...a,
      publishedAt: a.status === 'published' ? (when === 'later' ? a.publishedAt : a.publishedAt && article?.status === 'published' && !isScheduled(article) ? a.publishedAt : new Date().toISOString()) : a.publishedAt,
    };
    const parsed = articleInputSchema.safeParse(body);
    const e: Errors = {};
    if (!parsed.success) for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
    if (a.status === 'published' && when === 'later' && (!a.publishedAt || new Date(a.publishedAt) <= new Date())) e.publishedAt = 'زمان انتشار باید در آینده باشد.';
    setErrors(e);
    if (Object.keys(e).length) {
      setError('چند فیلد را باید درست کنید؛ کنار هر کدام نوشته شده است.');
      return;
    }
    setBusy(true);
    try {
      const input = { ...parsed.data, coverFileId: await uploadFeaturedImage(cover, 'content') };
      if (article) {
        await api(`/admin/content/articles/${article.id}`, { method: 'PUT', body: { article: input, expectedUpdatedAt: article.updatedAt } });
        setNotice('ذخیره شد.');
        router.refresh();
      } else {
        const created = await api<AdminArticle>('/admin/content/articles', { method: 'POST', body: input });
        router.replace(`${articleHref(created.id)}?created=1`);
        router.refresh();
      }
    } catch (err) {
      const x = err as ClientApiError;
      if (x.fields) setErrors(x.fields);
      setError(x.status === 409 ? 'این مطلب در این فاصله ویرایش شده است. صفحه را دوباره باز کنید.' : x.message);
    } finally {
      setBusy(false);
    }
  }

  const disabled = !canManage;
  const live = article && article.status === 'published' && !isScheduled(article);

  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.preventDefault();
        void save();
      }}
      className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]"
    >
      <div className="min-w-0 space-y-6">
        <Card className="space-y-5 p-5 md:p-6">
          <fieldset>
            <legend className="text-sm font-medium text-text-strong">نوع</legend>
            <div className="mt-1 flex gap-5">
              {ARTICLE_TYPES.map((t) => <Radio key={t} name="type" label={ARTICLE_TYPE_LABEL[t]} checked={a.type === t} disabled={disabled} onChange={() => patch({ type: t })} />)}
            </div>
          </fieldset>
          <Field id="title" label="عنوان" required error={errors.title}>
            <Input id="title" value={a.title} disabled={disabled} onChange={(e) => patch({ title: e.target.value })} aria-invalid={!!errors.title || undefined} />
          </Field>
          <Field id="slug" label="نشانی" required error={errors.slug} hint="حروف کوچک انگلیسی، عدد و خط تیره؛ بعد از انتشار عوضش نکنید تا پیوندهای قبلی کار کنند.">
            <div className="flex items-stretch overflow-hidden rounded-control border border-border-strong bg-surface transition-[border-color,box-shadow] focus-within:border-focus focus-within:ring-[3px] focus-within:ring-[color-mix(in_oklab,var(--color-focus)_25%,transparent)] has-[[aria-invalid=true]]:border-danger" dir="ltr">
              <span className="grid place-items-center bg-surface-2 px-3 text-sm text-muted">/news/</span>
              <input
                id="slug"
                value={a.slug}
                disabled={disabled}
                onChange={(e) => patch({ slug: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                aria-invalid={!!errors.slug || undefined}
                aria-describedby={errors.slug ? 'slug-error' : 'slug-hint'}
                className="min-h-11 min-w-0 flex-1 bg-surface px-3 text-[15px] outline-none"
                placeholder="export-week-1406"
              />
            </div>
          </Field>
          <Field id="excerpt" label="خلاصه" required error={errors.excerpt} hint={`در فهرست اخبار و نتایج جست‌وجو. ${toPersianDigits(String(a.excerpt.length))} از ۳۰۰.`}>
            <Textarea id="excerpt" rows={3} value={a.excerpt} disabled={disabled} onChange={(e) => patch({ excerpt: e.target.value })} aria-invalid={!!errors.excerpt || undefined} />
          </Field>
        </Card>

        <Card className="p-0">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3 md:px-6">
            <h2 className="font-semibold">متن</h2>
            <div role="tablist" aria-label="متن" className="flex gap-1 rounded-control border border-border p-1">
              {(['write', 'preview'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={cn('min-h-9 rounded-[8px] px-3 text-sm font-medium', tab === t ? 'bg-surface-2 text-text-strong' : 'text-muted hover:text-text-strong')}
                >
                  {t === 'write' ? 'نوشتن' : 'پیش‌نمایش'}
                </button>
              ))}
            </div>
          </div>
          <div className="p-5 md:p-6">
            {tab === 'write' ? (
              <Field id="body" label="متن مطلب" error={errors.body} hint="خط خالی: پاراگراف تازه · «## » در آغاز خط: میان‌تیتر · «- » در آغاز خط: فهرست.">
                <Textarea id="body" rows={16} value={a.body} disabled={disabled} onChange={(e) => patch({ body: e.target.value })} aria-invalid={!!errors.body || undefined} className="leading-8" />
              </Field>
            ) : a.body.trim() ? (
              <article>
                <h2 className="text-2xl font-bold leading-snug">{a.title || 'بدون عنوان'}</h2>
                <RichText source={a.body} className="mt-5" headingLevel={3} />
              </article>
            ) : (
              <p className="py-10 text-center text-muted">هنوز متنی ننوشته‌اید.</p>
            )}
          </div>
        </Card>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="space-y-4 p-5">
          <Field id="status" label="وضعیت">
            <Select id="status" value={a.status} disabled={disabled} onChange={(e) => setStatus(e.target.value as ContentStatus)}>
              {CONTENT_STATUSES.map((s) => <option key={s} value={s}>{CONTENT_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          {a.status === 'published' ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-text-strong">زمان انتشار</legend>
              {live ? (
                <p className="text-sm text-muted">{`منتشر شده در ${formatJalaliDateTime(new Date(article!.publishedAt!))}`}</p>
              ) : (
                <>
                  <Radio name="when" label="همین حالا" checked={when === 'now'} disabled={disabled} onChange={() => setWhen('now')} />
                  <Radio
                    name="when"
                    label="زمان‌بندی"
                    checked={when === 'later'}
                    disabled={disabled}
                    onChange={() => {
                      setWhen('later');
                      if (!a.publishedAt || new Date(a.publishedAt) <= new Date()) patch({ publishedAt: join(tehranYmd(new Date(Date.now() + 86_400_000)), 9, 0) });
                    }}
                  />
                  {when === 'later' ? (
                    <div className="space-y-3 rounded-control bg-surface-2/50 p-3">
                      <JalaliDateField id="pubDate" label="روز انتشار" value={at.ymd} onChange={(ymd) => ymd && patch({ publishedAt: join(ymd, at.h, at.m) })} invalid={!!errors.publishedAt} />
                      <div className="flex items-center gap-2" dir="ltr">
                        <Select aria-label="ساعت" value={at.h} disabled={disabled} onChange={(e) => patch({ publishedAt: join(at.ymd, Number(e.target.value), at.m) })}>
                          {HOURS.map((h) => <option key={h} value={h}>{toPersianDigits(String(h).padStart(2, '0'))}</option>)}
                        </Select>
                        <span aria-hidden>:</span>
                        <Select aria-label="دقیقه" value={MINUTES.includes(at.m) ? at.m : 0} disabled={disabled} onChange={(e) => patch({ publishedAt: join(at.ymd, at.h, Number(e.target.value)) })}>
                          {MINUTES.map((m) => <option key={m} value={m}>{toPersianDigits(String(m).padStart(2, '0'))}</option>)}
                        </Select>
                      </div>
                      <p className="text-xs text-muted">به وقت تهران.</p>
                    </div>
                  ) : null}
                  {errors.publishedAt ? <p className="text-[13px] text-danger">{errors.publishedAt}</p> : null}
                </>
              )}
            </fieldset>
          ) : null}
          <Checkbox label="مطلب ویژه (اول فهرست اخبار)" checked={a.featured} disabled={disabled} onChange={(e) => patch({ featured: e.target.checked })} />
          <Field id="tag" label="برچسب‌ها" optional error={errors.tags} hint="با Enter اضافه کنید؛ حداکثر ۸ برچسب.">
            <Input
              id="tag"
              value={tag}
              disabled={disabled || a.tags.length >= 8}
              onChange={(e) => setTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',' || e.key === '،') {
                  e.preventDefault();
                  addTag();
                }
              }}
              onBlur={addTag}
            />
          </Field>
          {a.tags.length ? (
            <ul className="flex flex-wrap gap-2" aria-label="برچسب‌های مطلب">
              {a.tags.map((t) => (
                <li key={t} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-1 ps-3 pe-1 text-sm">
                  {t}
                  <button type="button" disabled={disabled} onClick={() => patch({ tags: a.tags.filter((x) => x !== t) })} className="grid size-7 place-items-center rounded-full text-muted hover:bg-border hover:text-text" aria-label={`حذف برچسب ${t}`}>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <FeaturedImageField currentId={article?.coverFileId} selection={cover} onChange={(file) => { setCover(file); setNotice(null); }} disabled={disabled || busy} scope="content" />
          {error ? <Alert tone="danger" title={error} /> : null}
          {notice ? <p role="status" className="text-sm text-success">{notice}</p> : null}
          {canManage ? (
            <Button variant="accent" type="submit" loading={busy} disabled={!!article && !dirty} className="w-full">
              {article ? 'ذخیره' : 'ساخت مطلب'}
            </Button>
          ) : null}
          {live ? (
            <a href={`/news/${article!.slug}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium text-link hover:underline">
              دیدن در سایت <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ) : null}
        </Card>
      </aside>
    </form>
  );
}
