import type { CompanyLearningView, CompanyProgramView } from '@radar/contracts';
import { Alert, Badge, buttonVariants, Card, StatePanel } from '@radar/ui';
import { ArrowLeft, BookOpen, Lock, MapPinned, Target } from 'lucide-react';
import Link from 'next/link';
import { dayRange } from '@/components/admin/programs/bits';
import { CompanyProgramTabs } from '@/components/learning/bits';
import { LearningCenter } from '@/components/learning/company-learning';
import { RoadmapPhases, RoadmapSummary } from '@/components/roadmap/board';
import type { NextStep } from '@/components/workspace/gate-page';
import { toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));

/** Company › Program & Learning (Company spec §13.3): the roadmap (A) and the learning center (B, 6.2a). */
export function CompanyProgram({ v, next, learning }: { v: CompanyProgramView; next?: NextStep | null; learning: CompanyLearningView | null }) {
  const range = v.program ? dayRange(v.program.startsOn, v.program.endsOn) : null;
  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold md:text-[28px]">برنامه و آموزش</h1>
        <p className="mt-1 text-muted">{v.program ? [v.program.title, range].filter(Boolean).join(' · ') : 'نقشه‌ی راه برنامه‌ی شتاب‌دهی، دوره‌ها و منابع آموزشی.'}</p>
      </div>
      {v.state === 'preview' ? null : <CompanyProgramTabs active="program" resources={learning?.resources} />}
      {v.state === 'preview' ? <Preview v={v} next={next ?? null} /> : <Roadmap v={v} />}
      {learning ? (
        <LearningCenter v={learning} />
      ) : (
        <Card role="alert" className="min-w-0">
          <StatePanel icon={<BookOpen aria-hidden />} title="مرکز آموزش بارگذاری نشد" description="اتصال را بررسی کنید و صفحه را دوباره باز کنید." />
        </Card>
      )}
    </div>
  );
}

function Roadmap({ v }: { v: CompanyProgramView }) {
  const r = v.roadmap;
  return (
    <section className="space-y-4" aria-labelledby="roadmap-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="roadmap-title" className="text-xl font-semibold">نقشه‌ی راه شما</h2>
        <span className="text-sm text-muted">کوچ برنامه آن را با پیشرفت شما به‌روز می‌کند.</span>
      </div>
      {v.state === 'archived' ? <Alert tone="info" title="فقط‌خواندنی">برنامه‌ی شما به پایان رسیده است؛ نقشه‌ی راه به‌عنوان سابقه نگه داشته می‌شود.</Alert> : null}
      {r && r.phases.length ? (
        <>
          <RoadmapSummary r={r} />
          <RoadmapPhases r={r} />
        </>
      ) : (
        <Card className="min-w-0">
          <StatePanel icon={<MapPinned aria-hidden />} title="نقشه‌ی راه هنوز آماده نیست" description="کوچ برنامه فازها، اهداف و نقاط عطف شما را تعریف می‌کند و همین‌جا نشان داده می‌شود." />
        </Card>
      )}
    </section>
  );
}

function Preview({ v, next }: { v: CompanyProgramView; next: NextStep | null }) {
  const phases = v.preview?.phases ?? [];
  return (
    <section className="space-y-4" aria-labelledby="preview-title">
      <Card className="min-w-0 overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center md:p-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-primary-soft text-link"><Lock className="size-6" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="preview-title" className="text-lg font-semibold">نمای کلی مسیر برنامه</h2>
              <Badge tone="neutral">پیش‌نمایش</Badge>
            </div>
            <p className="mt-1 text-[15px] leading-7 text-muted">بعد از پذیرش، نقشه‌ی راه اختصاصی شما با اهداف، نقاط عطف و مهلت‌ها همین‌جا باز می‌شود و کوچ برنامه آن را با شما پیش می‌برد.</p>
            {next ? <p className="mt-2 text-sm text-text"><span className="font-semibold text-text-strong">قدم بعدی شما: </span>{next.title}</p> : null}
          </div>
          {next ? <Link href={next.cta.href} className={buttonVariants({ variant: 'accent' })}>{next.cta.label} <ArrowLeft aria-hidden /></Link> : null}
        </div>
        {phases.length ? (
          <ol className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
            {phases.map((p, i) => (
              <li key={`${i}-${p.title}`} className="min-w-0 bg-surface p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold tabular text-muted">{n(i + 1)}</span>
                  <h3 className="font-semibold text-text-strong">{p.title}</h3>
                </div>
                {p.objectives.length ? (
                  <ul className="mt-3 space-y-1.5">
                    {p.objectives.map((o) => (
                      <li key={o} className="flex items-start gap-2 text-[14.5px] leading-7 text-text"><Target className="mt-1.5 size-4 shrink-0 text-muted" aria-hidden /> {o}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="p-6 text-sm text-muted">مسیر این برنامه هنوز منتشر نشده است.</p>
        )}
      </Card>
    </section>
  );
}
