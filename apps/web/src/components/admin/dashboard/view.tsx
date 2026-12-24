import type { AdminDashboardView, DashboardItem, DashboardMetric, DashboardTone, DashboardWidget } from '@radar/contracts';
import { Alert, Card, cn } from '@radar/ui';
import { CheckCircle2, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { formatJalaliDate, formatJalaliDateTime, formatNumber, formatToman, toPersianDigits } from '@/lib/format';

const DOT: Record<DashboardTone, string> = {
  neutral: 'bg-border-strong',
  success: 'bg-success',
  attention: 'bg-warning',
  danger: 'bg-danger',
};

/** Times close to now read as date + time; others as a date. */
function when(iso: string): string {
  const d = new Date(iso);
  return Math.abs(d.getTime() - Date.now()) < 7 * 24 * 3600 * 1000 ? formatJalaliDateTime(d) : formatJalaliDate(d, { day: 'numeric', month: 'long', year: 'numeric' });
}

function Metric({ m }: { m: DashboardMetric }) {
  const body = (
    <>
      <span className="block text-[22px] font-bold leading-tight text-text-strong tabular">{m.money ? formatToman(m.value) : formatNumber(m.value)}</span>
      <span className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
        {m.tone && m.tone !== 'neutral' && m.value > 0 ? <span className={cn('size-2 shrink-0 rounded-full', DOT[m.tone])} aria-hidden /> : null}
        {m.label}
      </span>
    </>
  );
  return m.href ? (
    <Link href={m.href} className="block min-w-0 rounded-[12px] bg-surface-2/60 px-3.5 py-3 transition-colors hover:bg-surface-2">
      {body}
    </Link>
  ) : (
    <div className="min-w-0 rounded-[12px] bg-surface-2/60 px-3.5 py-3">{body}</div>
  );
}

function Item({ it }: { it: DashboardItem }) {
  const inner = (
    <>
      {it.tone && it.tone !== 'neutral' ? <span className={cn('mt-2 size-2 shrink-0 rounded-full', DOT[it.tone])} aria-hidden /> : <span className="mt-2 size-2 shrink-0" aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-text-strong">{toPersianDigits(it.title)}</span>
        <span className="block truncate text-[13px] text-muted">
          {toPersianDigits(it.meta)}
          {it.at ? ` · ${when(it.at)}` : ''}
        </span>
      </span>
      {it.href ? <ChevronLeft className="mt-1.5 size-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5" aria-hidden /> : null}
    </>
  );
  return (
    <li>
      {it.href ? (
        <Link href={it.href} className="group flex items-start gap-3 px-5 py-3 hover:bg-surface-2/60">
          {inner}
        </Link>
      ) : (
        <div className="flex items-start gap-3 px-5 py-3">{inner}</div>
      )}
    </li>
  );
}

function Widget({ w }: { w: DashboardWidget }) {
  return (
    <Card className="flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold">{w.title}</h2>
        <Link href={w.href} className="shrink-0 text-sm font-medium text-link hover:underline">
          همه
        </Link>
      </div>
      {w.metrics.length ? (
        <div className={cn('grid gap-2 px-5 pt-4', w.metrics.length === 1 ? 'grid-cols-1' : w.metrics.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {w.metrics.map((m) => (
            <Metric key={m.label} m={m} />
          ))}
        </div>
      ) : null}
      {w.items.length ? (
        <ul className="mt-2 divide-y divide-border pb-2">
          {w.items.map((it, i) => (
            <Item key={`${it.title}-${i}`} it={it} />
          ))}
        </ul>
      ) : (
        <p className="px-5 py-5 text-sm text-muted">{w.empty ?? 'موردی نیست.'}</p>
      )}
    </Card>
  );
}

/** Admin dashboard (Admin spec §3, Module 1): what needs action first, then each area this admin may see. */
export function AdminDashboard({ name, d }: { name: string; d: AdminDashboardView }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold md:text-[28px]">سلام، {name}</h1>
      </div>

      {d.failed.length ? (
        <Alert tone="warning" title="بخشی از داشبورد بارگذاری نشد">
          {d.failed.join('، ')} در دسترس نبود. بقیه‌ی بخش‌ها به‌روزند؛ چند لحظه بعد صفحه را دوباره باز کنید.
        </Alert>
      ) : null}

      <Card aria-labelledby="actions-title">
        <div className="border-b border-border px-5 py-4">
          <h2 id="actions-title" className="text-lg font-semibold">نیاز به اقدام</h2>
        </div>
        {d.actions.length ? (
          <ul className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {d.actions.map((a) => (
              <li key={`${a.widget}-${a.label}`}>
                <Link href={a.href ?? '#'} className="group flex items-center gap-3 rounded-[12px] border border-border px-4 py-3 transition-colors hover:bg-surface-2/60">
                  <span className="grid min-w-10 place-items-center rounded-full bg-accent px-2.5 py-1 text-sm font-bold text-on-accent tabular">{formatNumber(a.value)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-text-strong">{a.label}</span>
                    <span className="block truncate text-[13px] text-muted">{a.widget}</span>
                  </span>
                  <ChevronLeft className="size-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 px-5 py-5 text-sm text-muted">
            <CheckCircle2 className="size-5 text-success" aria-hidden /> کار معوقه‌ای نیست؛ همه‌ی درخواست‌ها رسیدگی شده‌اند.
          </p>
        )}
      </Card>

      {d.widgets.length ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {d.widgets.map((w) => (
            <Widget key={w.key} w={w} />
          ))}
        </div>
      ) : (
        <Card className="px-6 py-10 text-center">
          <h2 className="font-semibold text-text-strong">بخشی برای نمایش نیست</h2>
          <p className="mt-1 text-sm text-muted">مجوزهای شما هنوز به هیچ بخشی از پنل دسترسی نمی‌دهند. از مدیر ارشد بخواهید نمایه‌ی مجوز مناسب را به شما بدهد.</p>
        </Card>
      )}
    </div>
  );
}
