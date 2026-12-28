'use client';

import type { CompanyLessonView } from '@radar/contracts';
import { Alert, Badge, Button, buttonVariants, Card } from '@radar/ui';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Download, FileX, LoaderCircle, VideoOff } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate } from '@/lib/format';
import { fileLine, KindIcon, minutesText, n } from './bits';
import { companyCourseHref, companyLessonHref, learningFileHref } from './paths';
import { QuizPanel } from './quiz-panel';

const day = (iso: string) => formatJalaliDate(new Date(iso), { day: 'numeric', month: 'long', year: 'numeric' });

/** Company › lesson: text, video (seekable stream), downloadable resources and «done» (Company spec §13.3 B, P-45). */
export function LessonView({ initial }: { initial: CompanyLessonView }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justDone, setJustDone] = useState(false);
  const paragraphs = v.lesson.body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  async function complete() {
    setBusy(true);
    setError(null);
    try {
      setV(await api<CompanyLessonView>(`/workspace/company/learning/courses/${v.course.id}/lessons/${v.lesson.id}/complete`, { method: 'POST' }));
      setJustDone(true);
    } catch (e) {
      setError((e as ClientApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {v.state === 'archived' ? <Alert tone="info" title="فقط‌خواندنی">برنامه‌ی شما به پایان رسیده است؛ درس برای مرور باز است.</Alert> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        <span>{`درس ${n(v.lesson.position)} از ${n(v.lesson.total)}`}</span>
        {v.lesson.minutes ? <span className="inline-flex items-center gap-1"><Clock className="size-4" aria-hidden />{minutesText(v.lesson.minutes)}</span> : null}
        {v.done ? <Badge tone="success" dot>انجام‌شده</Badge> : null}
      </div>

      {v.video ? (
        <Card className="min-w-0 overflow-hidden p-0">
          <video controls preload="metadata" controlsList="nodownload" className="aspect-video w-full bg-black" src={learningFileHref(v.video.resourceId)} aria-label={`ویدئوی درس: ${v.video.title}`}>
            مرورگر شما پخش ویدئو را پشتیبانی نمی‌کند.
          </video>
          <div className="border-t border-border px-4 py-3 text-[13px] text-muted">{`${v.video.title} · ${fileLine('video', v.video.size)}`}</div>
        </Card>
      ) : v.videoUnavailable ? (
        <Card className="flex min-w-0 items-center gap-3 p-5 text-sm text-muted"><VideoOff className="size-5 shrink-0" aria-hidden /> ویدئوی این درس فعلاً در دسترس نیست.</Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {paragraphs.length ? (
            <Card className="min-w-0 p-5 md:p-7">
              <div className="max-w-[68ch] space-y-4 text-[15.5px] leading-8 text-text">
                {paragraphs.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
              </div>
            </Card>
          ) : null}
          {v.resources.length ? (
            <Card className="min-w-0 overflow-hidden p-0">
              <h2 className="border-b border-border px-5 py-4 text-lg font-semibold">منابع این درس</h2>
              <ul className="divide-y divide-border">
                {v.resources.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-4">
                    {r.file ? <KindIcon kind={r.file.kind} /> : <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-surface-2 text-muted"><FileX className="size-5" aria-hidden /></span>}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-text-strong">{r.title}</div>
                      <div className="mt-0.5 text-[13px] text-muted">{r.file ? fileLine(r.file.kind, r.file.size) : 'این منبع فعلاً در دسترس نیست.'}</div>
                      {r.description ? <p className="mt-1 text-[13.5px] leading-6 text-text">{r.description}</p> : null}
                    </div>
                    {r.file ? (
                      <a href={learningFileHref(r.id)} className={buttonVariants({ variant: 'secondary', size: 'sm' })} aria-label={`دریافت ${r.title}`}>
                        <Download aria-hidden /> دریافت
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {v.quiz ? <QuizPanel v={{ ...v, quiz: v.quiz }} onResult={(next) => { setJustDone(!v.done && !!next.done); setV(next); }} /> : null}
        </div>

        <aside className="min-w-0 space-y-4">
          <Card className="p-5">
            <h2 className="text-base font-semibold">وضعیت درس</h2>
            {justDone ? <Alert tone="success" title="این درس برای شرکت شما ثبت شد." className="mt-3" /> : null}
            {error ? <Alert tone="danger" title={error} className="mt-3" /> : null}
            {v.done ? (
              <p className="mt-3 flex items-start gap-2 text-sm text-text"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{`انجام‌شده در ${day(v.done.at)} توسط ${v.done.by}`}</p>
            ) : v.canComplete ? (
              <>
                <p className="mt-2 text-sm leading-7 text-muted">وقتی درس را خواندید یا دیدید، آن را تمام‌شده علامت بزنید تا پیشرفت شرکت ثبت شود.</p>
                <Button variant="accent" onClick={complete} disabled={busy} aria-busy={busy} className="mt-4 w-full">
                  {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />} {busy ? 'در حال ثبت…' : 'این درس را تمام کردم'}
                </Button>
              </>
            ) : v.canAttempt && v.quiz ? (
              <>
                <p className="mt-2 text-sm leading-7 text-muted">{`این درس با قبولی در آزمون پایانی تمام می‌شود: دست‌کم ${v.quiz.passPercent.toLocaleString('fa-IR')}٪ پاسخ درست.`}</p>
                <a href="#quiz" className={`${buttonVariants({ variant: 'secondary' })} mt-4 w-full`}>رفتن به آزمون</a>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">این درس انجام نشده است.</p>
            )}
          </Card>
          <nav aria-label="درس قبلی و بعدی" className="grid gap-2">
            {v.next ? (
              <Link href={companyLessonHref(v.course.id, v.next.id)} className={`${buttonVariants({ variant: v.done ? 'accent' : 'secondary' })} w-full justify-between`}>
                <span className="truncate">{`درس بعد: ${v.next.title}`}</span> <ArrowLeft aria-hidden />
              </Link>
            ) : (
              <Link href={companyCourseHref(v.course.id)} className={`${buttonVariants({ variant: 'secondary' })} w-full`}>بازگشت به دوره</Link>
            )}
            {v.prev ? (
              <Link href={companyLessonHref(v.course.id, v.prev.id)} className={`${buttonVariants({ variant: 'ghost' })} w-full justify-between`}>
                <ArrowRight aria-hidden /> <span className="truncate">{`درس قبل: ${v.prev.title}`}</span>
              </Link>
            ) : null}
          </nav>
        </aside>
      </div>
    </div>
  );
}
