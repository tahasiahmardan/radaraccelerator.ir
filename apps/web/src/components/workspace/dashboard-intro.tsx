import { LIFECYCLE_POSITION_LABEL, type Me, type WorkspaceNavigation } from '@radar/contracts';
import { Badge, buttonVariants, Card } from '@radar/ui';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { NavIconView } from '../icons';
import { StateIcon } from './state-badge';

/** Fallback dashboard for a workspace without its own dashboard page: greeting, (company) lifecycle status, and the workspace's modules. */
export function DashboardIntro({ me, nav }: { me: Me; nav: WorkspaceNavigation }) {
  const modules = nav.items.slice(1);
  const nextGate = nav.items.find((i) => i.gate?.cta)?.gate?.cta;
  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-muted">خوش آمدید</p>
        <h1 className="mt-1 text-[26px] font-bold md:text-[32px]">{me.fullName}</h1>
        {me.company ? <p className="mt-1 text-muted">{me.company.name}</p> : null}
      </div>

      {nav.lifecycle ? (
        <Card className="flex flex-col gap-5 p-6 md:flex-row md:items-center md:p-7">
          <div className="flex-1">
            <div className="text-sm text-muted">وضعیت شما در برنامه</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <span className="text-lg font-bold text-text-strong">{LIFECYCLE_POSITION_LABEL[nav.lifecycle]}</span>
              {nav.program ? <Badge tone="primary">{nav.program.title}</Badge> : null}
            </div>
          </div>
          {nextGate ? (
            <Link href={nextGate.href} className={buttonVariants({ variant: 'accent' })}>
              {nextGate.label}
              <ArrowLeft aria-hidden />
            </Link>
          ) : null}
        </Card>
      ) : null}

      <section aria-labelledby="modules-title">
        <h2 id="modules-title" className="mb-4 text-lg font-semibold">بخش‌های فضای کاری</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {modules.map((m) => (
            <Link key={m.key} href={m.href} className="group rounded-card border border-border bg-surface p-5 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-border-strong hover:shadow-pop">
              <div className="mb-4 flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-link">
                  <NavIconView name={m.icon} className="size-5" />
                </span>
                <StateIcon state={m.state} className="text-muted" />
              </div>
              <div className="font-semibold text-text-strong">{m.label}</div>
              <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted">{m.description}</p>
            </Link>
          ))}
        </div>
      </section>

    </div>
  );
}
