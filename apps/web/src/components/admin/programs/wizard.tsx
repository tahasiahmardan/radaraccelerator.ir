'use client';

import { PROGRAM_STEP_LABELS, PROGRAM_STEPS, PROGRAM_STATUS_LABELS, type AdminProgramDetail, type AdmissionSetupView, type ProgramStep, type StaffCandidate } from '@radar/contracts';
import { Alert, Button, Card, cn } from '@radar/ui';
import { ArrowLeft, Check, CircleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { formatNumber } from '@/lib/format';
import { BackLink } from '../users/bits';
import { dayRange, jalaliDay, priceText, programHref, PROGRAMS_BASE, setupHref } from './bits';
import { AdmissionStep } from './admission-step';
import { CapacityStep, GeneralStep, ReviewStep, ScheduleStep, StaffStep } from './steps';

/** What the active step exposes so step links can save before leaving. */
export interface StepHandle {
  dirty: boolean;
  save: () => Promise<boolean>;
}

const WizardContext = createContext<{ register: (h: StepHandle | null) => void; go: (href: string) => Promise<void> } | null>(null);
export function useWizard() {
  const c = useContext(WizardContext);
  if (!c) throw new Error('useWizard outside ProgramWizard');
  return c;
}

const stepDone = (p: AdminProgramDetail, s: ProgramStep, admission?: AdmissionSetupView | null) => {
  if (s === 'admission') return !!admission && admission.version !== '' && admission.missing.length === 0;
  const items = p.readiness.filter((r) => r.step === s && r.blocking);
  return s === 'review' ? false : items.every((r) => r.ok);
};

/**
 * The guided program builder (Admin spec §4.2), laid out as in design 1.3: chevron steps, the step's
 * form, and a summary with what is still missing before publishing. Moving between steps saves first.
 */
export function ProgramWizard({ program, step, candidates, admission = null }: { program: AdminProgramDetail | null; step: ProgramStep; candidates: StaffCandidate[]; admission?: AdmissionSetupView | null }) {
  const router = useRouter();
  const handle = useRef<StepHandle | null>(null);
  const [leaving, setLeaving] = useState(false);
  const index = PROGRAM_STEPS.indexOf(step);

  async function go(href: string) {
    if (handle.current?.dirty) {
      setLeaving(true);
      const ok = await handle.current.save();
      setLeaving(false);
      if (!ok) return;
    }
    router.push(href);
  }

  const ctx = { register: (h: StepHandle | null) => void (handle.current = h), go };

  return (
    <WizardContext.Provider value={ctx}>
      <div className="min-w-0 space-y-6">
        <div className="space-y-2">
          <BackLink href={program ? programHref(program.id) : PROGRAMS_BASE}>{program ? program.title : 'برنامه‌ها و فعالیت‌ها'}</BackLink>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-muted">
                {program ? `${PROGRAM_STATUS_LABELS[program.status]} · ` : ''}مرحله‌ی {formatNumber(index + 1)} از {formatNumber(PROGRAM_STEPS.length)}
              </p>
              <h1 className="mt-1 text-2xl font-bold md:text-[28px]">{program ? 'تنظیم برنامه' : 'ساخت برنامه‌ی جدید'}</h1>
            </div>
          </div>
        </div>
        <Card className="hidden p-4 md:block">
          <StepLinks program={program} current={step} busy={leaving} admission={admission} />
        </Card>
        <MobileSteps program={program} current={step} admission={admission} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {step === 'general' || !program ? <GeneralStep key={program?.updatedAt ?? 'new'} program={program} /> : null}
            {program && step === 'schedule' ? <ScheduleStep key={program.updatedAt} program={program} /> : null}
            {program && step === 'capacity' ? <CapacityStep key={program.updatedAt} program={program} /> : null}
            {program && step === 'staff' ? <StaffStep key={program.updatedAt} program={program} candidates={candidates} /> : null}
            {program && step === 'admission' && admission ? <AdmissionStep key={admission.version || 'new'} program={program} setup={admission} /> : null}
            {program && step === 'review' ? (
              <ReviewStep key={program.updatedAt} program={program} admission={admission} />
            ) : null}
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">{program ? <Summary program={program} /> : <NewTips />}</aside>
        </div>
      </div>
    </WizardContext.Provider>
  );
}

function StepLinks({ program, current, busy, admission }: { program: AdminProgramDetail | null; current: ProgramStep; busy: boolean; admission: AdmissionSetupView | null }) {
  const { go } = useWizard();
  return (
    <ol className="flex gap-1" aria-label="مراحل ساخت برنامه" aria-busy={busy}>
      {PROGRAM_STEPS.map((s, i) => {
        const state = s === current ? 'current' : program && stepDone(program, s, admission) ? 'done' : 'todo';
        const clip = i === 0 ? 'polygon(100% 0, 14px 0, 0 50%, 14px 100%, 100% 100%)' : 'polygon(100% 0, 14px 0, 0 50%, 14px 100%, 100% 100%, calc(100% - 14px) 50%)';
        const cls = cn(
          'flex h-12 w-full items-center justify-center gap-1.5 px-5 text-[13px] font-semibold transition-[filter] focus-visible:outline-none focus-visible:brightness-90',
          state === 'done' && 'bg-primary text-on-primary hover:brightness-95',
          state === 'current' && 'bg-text-strong text-bg',
          state === 'todo' && 'bg-surface-2 text-muted hover:text-text-strong',
        );
        const label = (
          <>
            {state === 'done' ? <Check className="size-4" aria-hidden /> : null}
            <span className="truncate">{PROGRAM_STEP_LABELS[s]}</span>
            <span className="sr-only">{state === 'done' ? ' (کامل)' : state === 'current' ? ' (مرحله‌ی فعلی)' : ''}</span>
          </>
        );
        return (
          <li key={s} className="min-w-0 flex-1" style={{ clipPath: clip }} aria-current={state === 'current' ? 'step' : undefined}>
            {program && s !== current ? (
              <a
                href={setupHref(program.id, s)}
                onClick={(e) => {
                  e.preventDefault();
                  void go(setupHref(program.id, s));
                }}
                className={cls}
              >
                {label}
              </a>
            ) : (
              <span className={cn(cls, !program && s !== current && 'cursor-not-allowed opacity-70')} aria-disabled={!program && s !== current ? true : undefined}>
                {label}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Phones: thin progress segments (each a link) and the current step's name. */
function MobileSteps({ program, current, admission }: { program: AdminProgramDetail | null; current: ProgramStep; admission: AdmissionSetupView | null }) {
  const { go } = useWizard();
  const i = PROGRAM_STEPS.indexOf(current);
  return (
    <nav aria-label="مراحل ساخت برنامه" className="md:hidden">
      <ol className="grid grid-cols-6 gap-1.5">
        {PROGRAM_STEPS.map((s) => {
          const state = s === current ? 'current' : program && stepDone(program, s, admission) ? 'done' : 'todo';
          const bar = cn('block h-11 py-[18px]', !program && s !== current && 'pointer-events-none');
          const inner = <span className={cn('block h-2 rounded-full', state === 'done' ? 'bg-primary' : state === 'current' ? 'bg-text-strong' : 'bg-surface-2')} />;
          return (
            <li key={s} aria-current={s === current ? 'step' : undefined}>
              {program && s !== current ? (
                <a href={setupHref(program.id, s)} onClick={(e) => { e.preventDefault(); void go(setupHref(program.id, s)); }} className={bar} aria-label={`${PROGRAM_STEP_LABELS[s]}${state === 'done' ? ' (کامل)' : ''}`}>
                  {inner}
                </a>
              ) : (
                <span className={bar} aria-label={PROGRAM_STEP_LABELS[s]}>{inner}</span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-sm font-semibold text-text-strong">{PROGRAM_STEP_LABELS[current]}<span className="font-normal text-muted"> · {formatNumber(i + 1)} از {formatNumber(PROGRAM_STEPS.length)}</span></p>
    </nav>
  );
}

function Summary({ program: p }: { program: AdminProgramDetail }) {
  const { go } = useWizard();
  const missing = p.readiness.filter((r) => r.blocking && !r.ok && (p.status === 'draft' || r.key !== 'applyOpen'));
  const rows: [string, ReactNode][] = [
    ['ثبت‌نام', dayRange(p.applyFrom, p.applyUntil)],
    ['شروع', jalaliDay(p.startsOn)],
    ['پایان', jalaliDay(p.endsOn)],
    ['ظرفیت', p.capacity ? `${formatNumber(p.capacity)} شرکت` : null],
    ['قیمت', p.priceIrr === null ? null : priceText(p.priceIrr)],
    ['کوچ‌ها', p.staffCounts.coach ? `${formatNumber(p.staffCounts.coach)} نفر` : null],
  ];
  return (
    <>
      <Card className="p-5">
        <h2 className="font-semibold">خلاصه‌ی برنامه</h2>
        <p className="mt-1 truncate text-sm text-muted">{p.title}</p>
        <dl className="mt-4 space-y-3 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-muted">{k}</dt>
              <dd className={cn('text-end font-medium', v ? 'text-text-strong' : 'text-muted')}>{v ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {p.status === 'draft' || missing.length ? (
        missing.length ? (
          <Alert tone="warning" title={p.status === 'draft' ? 'قبل از انتشار' : 'برای ماندن روی سایت لازم است'}>
            <ul className="mt-1 space-y-1">
              {missing.map((m) => (
                <li key={m.key} className="flex items-start gap-2">
                  <CircleAlert className="mt-1 size-3.5 shrink-0" aria-hidden />
                  <a href={setupHref(p.id, m.step)} onClick={(e) => { e.preventDefault(); void go(setupHref(p.id, m.step)); }} className="underline-offset-4 hover:underline">{m.label}</a>
                </li>
              ))}
            </ul>
          </Alert>
        ) : (
          <Alert tone="success" title="آماده‌ی انتشار">همه‌ی موارد لازم کامل است. در مرحله‌ی آخر می‌توانید برنامه را منتشر کنید.</Alert>
        )
      ) : null}
    </>
  );
}

function NewTips() {
  return (
    <Card className="p-5 text-sm leading-7 text-muted">
      <h2 className="font-semibold text-text-strong">چطور ساخته می‌شود</h2>
      <ul className="mt-2 list-disc space-y-1 ps-5 marker:text-border-strong">
        <li>با ذخیره‌ی همین مرحله، برنامه به‌صورت پیش‌نویس ساخته می‌شود.</li>
        <li>پیش‌نویس فقط در پنل دیده می‌شود؛ هر وقت کامل شد منتشرش کنید.</li>
        <li>شما مسئول برنامه می‌شوید و در مرحله‌ی کارکنان می‌توانید عوضش کنید.</li>
      </ul>
    </Card>
  );
}

/** Footer of each step: previous step, and save & continue. */
export function StepFooter({ program, step, busy, submitLabel }: { program: AdminProgramDetail | null; step: ProgramStep; busy: boolean; submitLabel?: string }) {
  const { go } = useWizard();
  const i = PROGRAM_STEPS.indexOf(step);
  const prev = i > 0 ? PROGRAM_STEPS[i - 1] : null;
  const next = PROGRAM_STEPS[i + 1];
  return (
    <div className="flex flex-wrap-reverse items-center justify-between gap-3 border-t border-border pt-5">
      {prev && program ? (
        <Button type="button" variant="secondary" onClick={() => void go(setupHref(program.id, prev))}>مرحله‌ی قبل</Button>
      ) : (
        <span />
      )}
      <Button variant="accent" type="submit" loading={busy}>
        {submitLabel ?? (next ? `ذخیره و ادامه: ${PROGRAM_STEP_LABELS[next]}` : 'ذخیره')}
        <ArrowLeft aria-hidden />
      </Button>
    </div>
  );
}

export function StepCard({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-5 md:p-7">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? <p className="mt-1 text-sm leading-6 text-muted">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </Card>
  );
}

