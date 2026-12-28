'use client';

import { COURSE_STATUSES, COURSE_STATUS_LABELS, LEARNING_LIMITS, type AdminCourseView, type CourseStatus, type LibraryPick, type Quiz } from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Radio, Select, Textarea } from '@radar/ui';
import { ArrowDown, ArrowUp, BookOpen, Film, Plus, Save, Trash2, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { FeaturedImageField, uploadFeaturedImage, type FeaturedImageSelection } from '@/components/admin/featured-image-field';
import { api, type ClientApiError } from '@/lib/client-api';
import { CourseStatusBadge, fileLine, minutesText, n } from './bits';
import { ADMIN_LIBRARY, adminCourseHref } from './paths';
import { emptyQuiz, QuizEditor } from './quiz-editor';

const STATUS_HINTS: Record<CourseStatus, string> = {
  draft: 'فقط مدیران آن را می‌بینند.',
  published: 'شرکت‌های پذیرفته‌شده‌ی برنامه‌های انتخاب‌شده آن را می‌بینند و یاد می‌گیرند.',
  archived: 'از فهرست شرکت‌ها برداشته می‌شود؛ پیشرفت ثبت‌شده در سوابق می‌ماند.',
};

type Info = { title: string; summary: string; objectives: string[]; status: CourseStatus; programIds: string[] };
const infoOf = (v: AdminCourseView | null): Info => (v ? { title: v.title, summary: v.summary, objectives: v.objectives.length ? v.objectives : [''], status: v.status, programIds: v.programIds } : { title: '', summary: '', objectives: [''], status: 'draft', programIds: [] });

/** Admin › courses › course information: create (no view yet) or update (Admin spec §4.4, P-45). */
export function CourseInfoForm({ view, programs, onSaved, readOnly }: { view: AdminCourseView | null; programs: { id: string; title: string }[]; onSaved?: (v: AdminCourseView) => void; readOnly?: boolean }) {
  const router = useRouter();
  const [d, setD] = useState<Info>(() => infoOf(view));
  const [cover, setCover] = useState<FeaturedImageSelection>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const patch = (p: Partial<Info>) => {
    setD((x) => ({ ...x, ...p }));
    setSaved(false);
  };

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const body = { ...d, coverFileId: await uploadFeaturedImage(cover), objectives: d.objectives.map((o) => o.trim()).filter(Boolean), version: view ? view.version : null };
      const v = await api<AdminCourseView>(view ? `/admin/learning/courses/${view.id}` : '/admin/learning/courses', { method: view ? 'PUT' : 'POST', body });
      if (!view) {
        router.push(adminCourseHref(v.id));
        return;
      }
      setD(infoOf(v));
      setCover(undefined);
      setSaved(true);
      onSaved?.(v);
    } catch (e) {
      const err = e as ClientApiError;
      setErrors(err.fields ?? {});
      setError(err.status === 409 ? 'این دوره در این فاصله تغییر کرده است. صفحه را دوباره باز کنید.' : err.fields && Object.keys(err.fields).length ? 'چند مورد را باید اصلاح کنید؛ کنار هر کدام نوشته شده است.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  const ro = !!readOnly;
  return (
    <Card className="min-w-0 p-5 md:p-6">
      <h2 className="text-lg font-semibold">اطلاعات دوره</h2>
      <div className="mt-4 space-y-4">
        {error ? <Alert tone="danger" title={error} /> : null}
        {saved ? <Alert tone="success" title="اطلاعات دوره ذخیره شد." /> : null}
        <Field id="c-title" label="عنوان دوره" required error={errors.title}>
          <Input id="c-title" value={d.title} maxLength={LEARNING_LIMITS.titleMax} disabled={ro} onChange={(e) => patch({ title: e.target.value })} />
        </Field>
        <Field id="c-summary" label="معرفی دوره" required hint="شرکت‌ها پیش از پذیرش هم این معرفی را می‌بینند." error={errors.summary}>
          <Textarea id="c-summary" rows={3} value={d.summary} maxLength={LEARNING_LIMITS.summaryMax} disabled={ro} onChange={(e) => patch({ summary: e.target.value })} />
        </Field>
        <FeaturedImageField currentId={view?.coverFileId} selection={cover} onChange={(file) => { setCover(file); setSaved(false); }} disabled={ro || busy} />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text-strong">اهداف دوره <span className="font-normal text-muted">(اختیاری)</span></legend>
          {d.objectives.map((o, i) => (
            <div key={i} className="flex gap-2">
              <label htmlFor={`c-obj-${i}`} className="sr-only">{`هدف ${n(i + 1)}`}</label>
              <Input id={`c-obj-${i}`} value={o} maxLength={LEARNING_LIMITS.objectiveMax} disabled={ro} onChange={(e) => patch({ objectives: d.objectives.map((x, j) => (j === i ? e.target.value : x)) })} aria-invalid={!!errors[`objectives.${i}`]} />
              {ro || d.objectives.length === 1 ? null : (
                <Button variant="ghost" size="icon" onClick={() => patch({ objectives: d.objectives.filter((_, j) => j !== i) })} aria-label={`حذف هدف ${n(i + 1)}`}><Trash2 aria-hidden /></Button>
              )}
            </div>
          ))}
          {errors.objectives ? <p className="text-[13px] text-danger">{errors.objectives}</p> : null}
          {ro || d.objectives.length >= LEARNING_LIMITS.objectivesMax ? null : (
            <Button variant="ghost" size="sm" onClick={() => patch({ objectives: [...d.objectives, ''] })}><Plus aria-hidden /> هدف دیگر</Button>
          )}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium text-text-strong">وضعیت</legend>
          <div className="mt-1 space-y-1">
            {COURSE_STATUSES.map((s) => (
              <div key={s} className="flex flex-wrap items-center gap-x-3">
                <Radio name="c-status" label={COURSE_STATUS_LABELS[s]} checked={d.status === s} disabled={ro} onChange={() => patch({ status: s })} />
                <span className="text-[12.5px] leading-6 text-muted">{STATUS_HINTS[s]}</span>
              </div>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium text-text-strong">برنامه‌هایی که این دوره را دارند</legend>
          {programs.length ? (
            <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
              {programs.map((p) => (
                <Checkbox key={p.id} label={p.title} checked={d.programIds.includes(p.id)} disabled={ro} onChange={(e) => patch({ programIds: e.target.checked ? [...d.programIds, p.id] : d.programIds.filter((x) => x !== p.id) })} />
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted">هنوز برنامه‌ای ساخته نشده است. دوره را می‌توانید بعداً به برنامه‌ها بدهید.</p>
          )}
          {errors.programIds ? <p className="text-[13px] text-danger">{errors.programIds}</p> : null}
          {d.status === 'published' && !d.programIds.length ? <p className="mt-1 text-[13px] text-warning">دوره‌ی منتشرشده بدون برنامه را هیچ شرکتی نمی‌بیند.</p> : null}
        </fieldset>
      </div>
      {ro ? null : (
        <div className="mt-5 flex justify-end">
          <Button variant={!view ? 'accent' : 'primary'} onClick={save} disabled={busy} aria-busy={busy}><Save aria-hidden /> {busy ? 'در حال ذخیره…' : view ? 'ذخیره‌ی اطلاعات' : 'ساختن دوره'}</Button>
        </div>
      )}
    </Card>
  );
}

type Draft = { key: number; id: string | null; title: string; body: string; minutes: string; videoResourceId: string; resourceIds: string[]; quiz: Quiz | null; completions: number; attempts: number };
let seq = 0;
const toDrafts = (v: AdminCourseView): Draft[] => v.lessons.map((l) => ({ key: ++seq, id: l.id, title: l.title, body: l.body, minutes: l.minutes ? String(l.minutes) : '', videoResourceId: l.videoResourceId ?? '', resourceIds: l.resourceIds, quiz: l.quiz, completions: l.completions, attempts: l.attempts }));

/** Admin › course page: information and lessons share one version, so both editors work from the same view. */
export function CourseEditor({ initial }: { initial: AdminCourseView }) {
  const [view, setView] = useState(initial);
  const ro = !view.editable;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <CourseStatusBadge status={view.status} />
        <span>{`${n(view.lessons.length)} درس`}</span>
        <span className="inline-flex items-center gap-1"><Users className="size-4" aria-hidden />{`${n(view.learners.started)} شرکت شروع کرده، ${n(view.learners.completed)} شرکت تمام کرده`}</span>
      </div>
      {ro ? <Alert tone="info" title="فقط مشاهده">برای ویرایش دوره، دسترسی «مدیریت برنامه‌ها» لازم است.</Alert> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <CourseInfoForm view={view} programs={view.programs} onSaved={setView} readOnly={ro} />
        <LessonsEditor view={view} onSaved={setView} />
      </div>
    </div>
  );
}

function LessonsEditor({ view, onSaved }: { view: AdminCourseView; onSaved: (v: AdminCourseView) => void }) {
  const [items, setItems] = useState<Draft[]>(() => toDrafts(view));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const ro = !view.editable;
  const byId = useMemo(() => new Map(view.library.map((p) => [p.id, p])), [view.library]);
  const videos = view.library.filter((p) => p.kind === 'video');
  const docs = view.library.filter((p) => p.kind !== 'video');

  const change = (next: Draft[]) => {
    setItems(next);
    setDirty(true);
    setSaved(null);
  };
  const patch = (i: number, p: Partial<Draft>) => change(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    change(next);
  };
  const removedWithHistory = view.lessons.filter((l) => (l.completions || l.attempts) && !items.some((d) => d.id === l.id)).length;

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const lessons = items.map((d) => ({ id: d.id, title: d.title, body: d.body, minutes: d.minutes ? Number(d.minutes) : null, videoResourceId: d.videoResourceId || null, resourceIds: d.resourceIds, quiz: d.quiz }));
      const v = await api<AdminCourseView>(`/admin/learning/courses/${view.id}/lessons`, { method: 'PUT', body: { lessons, version: view.version } });
      setItems(toDrafts(v));
      setDirty(false);
      setSaved('درس‌ها ذخیره شد.');
      onSaved(v);
    } catch (e) {
      const err = e as ClientApiError;
      setErrors(err.fields ?? {});
      setError(err.status === 409 ? 'این دوره در این فاصله تغییر کرده است. صفحه را دوباره باز کنید.' : err.fields && Object.keys(err.fields).length ? 'چند درس را باید اصلاح کنید؛ کنار هر کدام نوشته شده است.' : err.message);
    } finally {
      setBusy(false);
    }
  }
  const fe = (i: number, f: string) => errors[`lessons.${i}.${f}`];

  return (
    <Card className="min-w-0 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">درس‌ها</h2>
        {view.library.length ? null : <Link href={ADMIN_LIBRARY} className="text-sm text-link hover:underline">رفتن به کتابخانه‌ی منابع</Link>}
      </div>
      <p className="mt-1 text-sm leading-7 text-muted">هر درس متن، یک ویدئو یا منابع قابل دریافت از کتابخانه دارد. ترتیب درس‌ها همان ترتیبی است که شرکت‌ها می‌بینند.</p>
      <div className="mt-4 space-y-4">
        {error ? <Alert tone="danger" title={error} /> : null}
        {saved ? <Alert tone="success" title={saved} /> : null}
        {errors.lessons ? <Alert tone="danger" title={errors.lessons} /> : null}
        {items.length ? (
          <ol className="space-y-4">
            {items.map((d, i) => {
              const id = `l-${d.key}`;
              const chosen = d.resourceIds.map((r) => byId.get(r)).filter((x): x is LibraryPick => !!x);
              const video = d.videoResourceId ? byId.get(d.videoResourceId) : undefined;
              return (
                <li key={d.key} className="rounded-card border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="grid size-7 place-items-center rounded-full bg-surface-2 text-sm font-bold tabular text-muted">{n(i + 1)}</span>
                      <span className="font-semibold text-text-strong">{d.title || 'درس تازه'}</span>
                      {d.completions ? <Badge tone="primary">{`${n(d.completions)} شرکت تمام کرده`}</Badge> : null}
                    </div>
                    {ro ? null : (
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`بالا بردن درس ${n(i + 1)}`}><ArrowUp aria-hidden /></Button>
                        <Button variant="ghost" size="icon" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`پایین آوردن درس ${n(i + 1)}`}><ArrowDown aria-hidden /></Button>
                        <Button variant="ghost" size="icon" onClick={() => change(items.filter((_, j) => j !== i))} aria-label={`حذف درس ${n(i + 1)}`}><Trash2 aria-hidden /></Button>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
                    <Field id={`${id}-title`} label="عنوان درس" required error={fe(i, 'title')}>
                      <Input id={`${id}-title`} value={d.title} maxLength={LEARNING_LIMITS.titleMax} disabled={ro} onChange={(e) => patch(i, { title: e.target.value })} />
                    </Field>
                    <Field id={`${id}-min`} label="مدت (دقیقه)" optional error={fe(i, 'minutes')}>
                      <Input id={`${id}-min`} inputMode="numeric" value={d.minutes} disabled={ro} onChange={(e) => patch(i, { minutes: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} />
                    </Field>
                  </div>
                  <Field id={`${id}-body`} label="متن درس" optional className="mt-4" hint="پاراگراف‌ها را با یک خط خالی از هم جدا کنید." error={fe(i, 'body')}>
                    <Textarea id={`${id}-body`} rows={5} value={d.body} maxLength={LEARNING_LIMITS.bodyMax} disabled={ro} onChange={(e) => patch(i, { body: e.target.value })} />
                  </Field>
                  <Field id={`${id}-video`} label="ویدئوی درس" optional className="mt-4" error={fe(i, 'videoResourceId')} hint={videos.length ? undefined : 'برای افزودن ویدئو، اول آن را در کتابخانه بارگذاری کنید.'}>
                    <Select id={`${id}-video`} value={d.videoResourceId} disabled={ro} onChange={(e) => patch(i, { videoResourceId: e.target.value })}>
                      <option value="">بدون ویدئو</option>
                      {videos.filter((p) => p.available || p.id === d.videoResourceId).map((p) => (
                        <option key={p.id} value={p.id}>{`${p.title} (${fileLine(p.kind, p.size)})`}</option>
                      ))}
                      {d.videoResourceId && !video ? <option value={d.videoResourceId}>ویدئوی برداشته‌شده از کتابخانه</option> : null}
                    </Select>
                  </Field>
                  {video && !video.available ? <p className="mt-1 text-[13px] text-warning">این ویدئو برای شرکت‌ها پنهان است.</p> : null}
                  <fieldset className="mt-4">
                    <legend className="text-sm font-medium text-text-strong">منابع قابل دریافت <span className="font-normal text-muted">{`(${n(chosen.length)} از حداکثر ${n(LEARNING_LIMITS.resourcesPerLesson)})`}</span></legend>
                    {chosen.length ? (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {chosen.map((p) => (
                          <li key={p.id}><Badge tone={p.available ? 'neutral' : 'warning'}>{p.title}{p.available ? '' : ' · پنهان'}</Badge></li>
                        ))}
                      </ul>
                    ) : null}
                    {fe(i, 'resourceIds') ? <p className="mt-1 text-[13px] text-danger">{fe(i, 'resourceIds')}</p> : null}
                    {ro ? null : docs.length ? (
                      <details className="mt-2 rounded-control border border-border">
                        <summary className="cursor-pointer px-3 py-2.5 text-sm text-link">انتخاب از کتابخانه</summary>
                        <div className="max-h-64 overflow-y-auto border-t border-border px-3 py-1">
                          {docs.filter((p) => p.available || d.resourceIds.includes(p.id)).map((p) => (
                            <Checkbox
                              key={p.id}
                              label={`${p.title} · ${p.category} · ${fileLine(p.kind, p.size)}`}
                              checked={d.resourceIds.includes(p.id)}
                              disabled={!d.resourceIds.includes(p.id) && d.resourceIds.length >= LEARNING_LIMITS.resourcesPerLesson}
                              onChange={(e) => patch(i, { resourceIds: e.target.checked ? [...d.resourceIds, p.id] : d.resourceIds.filter((x) => x !== p.id) })}
                              className="flex w-full"
                            />
                          ))}
                        </div>
                      </details>
                    ) : (
                      <p className="mt-1 text-[13px] text-muted">کتابخانه هنوز سندی ندارد.</p>
                    )}
                  </fieldset>
                  <div className="mt-4">
                    <Checkbox
                      label="آزمون پایان درس"
                      checked={!!d.quiz}
                      disabled={ro}
                      onChange={(e) => patch(i, { quiz: e.target.checked ? (d.quiz ?? emptyQuiz()) : null })}
                    />
                    <p className="text-[12.5px] text-muted">با آزمون، درس فقط با قبولی در آن تمام می‌شود. شرکت گزینه‌های درست را نمی‌بیند و می‌تواند دوباره تلاش کند.</p>
                    {d.attempts ? <p className="mt-1 text-[12.5px] text-muted">{`${n(d.attempts)} بار آزمون داده شده؛ تغییر پرسش‌ها نتیجه‌های قبلی را عوض نمی‌کند.`}</p> : null}
                    {d.quiz ? <QuizEditor id={id} quiz={d.quiz} onChange={(q) => patch(i, { quiz: q })} errors={(path) => fe(i, path)} readOnly={ro} /> : null}
                  </div>
                  {d.id && d.completions && !ro ? <p className="mt-3 text-[12.5px] text-muted">اگر این درس را حذف کنید، از دوره برداشته می‌شود ولی پیشرفت شرکت‌ها در سوابق می‌ماند.</p> : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="rounded-card border border-dashed border-border-strong px-6 py-10 text-center">
            <BookOpen className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-2 font-semibold text-text-strong">این دوره هنوز درسی ندارد</p>
            <p className="mt-1 text-sm text-muted">اولین درس را اضافه کنید؛ متن، ویدئو و منابع آن را از کتابخانه انتخاب کنید.</p>
          </div>
        )}
        {removedWithHistory ? <Alert tone="warning" title={`${n(removedWithHistory)} درسِ دارای پیشرفت شرکت‌ها حذف می‌شود`}>این درس‌ها از دوره برداشته می‌شوند و پیشرفت ثبت‌شده در سوابق می‌ماند.</Alert> : null}
      </div>
      {ro ? null : (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" onClick={() => change([...items, { key: ++seq, id: null, title: '', body: '', minutes: '', videoResourceId: '', resourceIds: [], quiz: null, completions: 0, attempts: 0 }])} disabled={items.length >= LEARNING_LIMITS.lessonsMax}>
            <Plus aria-hidden /> درس تازه
          </Button>
          <div className="flex items-center gap-3">
            {dirty ? <span className="text-sm text-muted">تغییرات ذخیره نشده</span> : null}
            <Button variant={dirty ? 'accent' : 'primary'} onClick={save} disabled={busy || !dirty} aria-busy={busy}><Save aria-hidden /> {busy ? 'در حال ذخیره…' : 'ذخیره‌ی درس‌ها'}</Button>
          </div>
        </div>
      )}
      {items.length ? <p className="mt-3 text-[12.5px] text-muted">{`جمع مدت: ${minutesText(items.reduce((s, d) => s + (Number(d.minutes) || 0), 0))} · ${n(items.filter((d) => d.videoResourceId).length)} درس با ویدئو`}<Film className="ms-1 inline size-3.5" aria-hidden /></p> : null}
    </Card>
  );
}
