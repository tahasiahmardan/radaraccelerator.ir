import type { DashboardNextStep, NavItem } from '@radar/contracts';
import { buttonVariants, Card } from '@radar/ui';
import { ArrowLeft, Check, Footprints } from 'lucide-react';
import Link from 'next/link';
import { NavIconView } from '../icons';
import { StateBadge } from './state-badge';

/**
 * Access-gated page (Company spec §15.B): module name, what it offers, why it is unavailable,
 * the required level, the steps to unlock, and a CTA to the actual next step.
 */
export type NextStep = DashboardNextStep & { cta: { label: string; href: string } };

export function GatePage({ item, next }: { item: NavItem; next?: NextStep | null }) {
  const gate = item.gate!;
  // A real next step from the company's own state beats the generic lifecycle CTA.
  const cta = next?.cta ?? gate.cta;
  return (
    <div className="mx-auto max-w-2xl py-4 md:py-10">
      <Card className="overflow-hidden">
        <div className="border-b border-border bg-surface-2 px-6 py-8 md:px-10">
          <div className="mb-5 grid size-14 place-items-center rounded-2xl border border-border bg-surface text-link">
            <NavIconView name={item.icon} className="size-7" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{item.label}</h1>
            <StateBadge state={item.state} />
          </div>
          <p className="mt-2 text-muted">{item.description}</p>
        </div>
        <div className="space-y-6 px-6 py-7 md:px-10">
          <p className="text-[15.5px] leading-8">{gate.reason}</p>
          {gate.requirement ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">سطح لازم:</span>
              <span className="font-semibold text-text-strong">{gate.requirement}</span>
            </div>
          ) : null}
          {gate.steps.length > 0 ? (
            <div>
              <div className="mb-3 text-sm font-semibold text-text-strong">قدم‌های باز شدن این بخش</div>
              <ol className="space-y-2.5">
                {gate.steps.map((s, i) => (
                  <li key={s} className="flex items-center gap-3 text-[15px]">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-xs font-semibold tabular">
                      {new Intl.NumberFormat('fa-IR').format(i + 1)}
                    </span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {next ? (
            <div className="rounded-[14px] border border-primary/40 bg-primary-soft px-5 py-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-link">
                <Footprints className="size-4" aria-hidden />
                قدم بعدی شما
              </div>
              <div className="mt-1.5 font-semibold text-text-strong">{next.title}</div>
              <p className="mt-0.5 text-sm leading-7 text-muted">{next.text}</p>
            </div>
          ) : null}
          {cta ? (
            <Link href={cta.href} className={buttonVariants({ variant: 'accent' })}>
              {cta.label}
              <ArrowLeft aria-hidden />
            </Link>
          ) : item.state === 'archived' ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Check className="size-4" aria-hidden />
              سوابق شما در این بخش حفظ شده است.
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
