import type { AdminProgramPage, AdminProgramRow } from '@radar/contracts';
import { buttonVariants, cn, StatePanel, Table, TBody, TD, TH, THead, TR } from '@radar/ui';
import { ChevronLeft, FolderKanban, SearchX } from 'lucide-react';
import Link from 'next/link';
import { formatNumber, formatSince } from '@/lib/format';
import { dayRange, jalaliDay, leadsText, programHref, PROGRAMS_BASE, ProgramStatusBadge } from './bits';

const staffLine = (p: AdminProgramRow) => {
  const parts = [p.staffCounts.coach ? `${formatNumber(p.staffCounts.coach)} کوچ` : null, p.capacity ? `ظرفیت ${formatNumber(p.capacity)}` : null].filter(Boolean);
  return parts.length ? parts.join('، ') : '—';
};

/** Programs as a table on wide screens and stacked rows on phones; each opens its management page. */
export function ProgramList({ data, query, canManage }: { data: AdminProgramPage; query: URLSearchParams; canManage: boolean }) {
  if (!data.items.length) {
    const filtered = [...query.keys()].some((k) => k !== 'page');
    return filtered ? (
      <StatePanel
        className="py-14"
        icon={<SearchX aria-hidden />}
        title="برنامه‌ای با این مشخصات پیدا نشد"
        description="جست‌وجو یا وضعیت را تغییر دهید."
        action={<Link href={PROGRAMS_BASE} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>پاک کردن فیلترها</Link>}
      />
    ) : (
      <StatePanel
        className="py-14"
        icon={<FolderKanban aria-hidden />}
        title="هنوز برنامه‌ای ساخته نشده است"
        description="هر برنامه‌ی شتاب‌دهی با چند مرحله‌ی کوتاه ساخته می‌شود و تا انتشار، فقط در پنل دیده می‌شود."
        action={canManage ? <Link href={`${PROGRAMS_BASE}/new`} className={buttonVariants({ variant: 'accent', size: 'sm' })}>ساخت اولین برنامه</Link> : undefined}
      />
    );
  }
  const from = (data.page - 1) * data.pageSize + 1;
  const to = from + data.items.length - 1;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const pageHref = (p: number) => {
    const sp = new URLSearchParams(query);
    if (p > 1) sp.set('page', String(p));
    else sp.delete('page');
    return sp.size ? `${PROGRAMS_BASE}?${sp}` : PROGRAMS_BASE;
  };
  return (
    <>
      <div className="hidden lg:block">
        <Table aria-label="برنامه‌ها">
          <THead>
            <tr>
              <TH>برنامه</TH>
              <TH>مسئول</TH>
              <TH>ثبت‌نام</TH>
              <TH>شروع</TH>
              <TH>وضعیت</TH>
              <TH><span className="sr-only">باز کردن</span></TH>
            </tr>
          </THead>
          <TBody>
            {data.items.map((p) => (
              <TR key={p.id} className="group relative hover:bg-surface-2/60">
                <TD className="max-w-[340px]">
                  <Link href={programHref(p.id)} className="font-medium text-text-strong after:absolute after:inset-0 hover:underline">{p.title}</Link>
                  <div className="mt-0.5 truncate text-xs text-muted">{staffLine(p)} · ویرایش {formatSince(new Date(p.updatedAt))}</div>
                </TD>
                <TD className="text-muted">{leadsText(p)}</TD>
                <TD className="whitespace-nowrap text-muted">{dayRange(p.applyFrom, p.applyUntil) ?? '—'}</TD>
                <TD className="whitespace-nowrap text-muted">{jalaliDay(p.startsOn) ?? '—'}</TD>
                <TD><ProgramStatusBadge status={p.status} /></TD>
                <TD className="w-10 text-end text-muted"><ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden /></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <ul className="divide-y divide-border lg:hidden" aria-label="برنامه‌ها">
        {data.items.map((p) => (
          <li key={p.id}>
            <Link href={programHref(p.id)} className="block px-4 py-4 hover:bg-surface-2/60">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 font-medium text-text-strong">{p.title}</span>
                <span className="shrink-0"><ProgramStatusBadge status={p.status} /></span>
              </div>
              <p className="mt-1.5 text-sm leading-6 text-muted">
                {dayRange(p.applyFrom, p.applyUntil) ? `ثبت‌نام ${dayRange(p.applyFrom, p.applyUntil)}` : 'بدون بازه‌ی ثبت‌نام'}
                {p.startsOn ? ` · شروع ${jalaliDay(p.startsOn)}` : ''}
              </p>
              <p className="truncate text-sm text-muted">{leadsText(p)}</p>
            </Link>
          </li>
        ))}
      </ul>
      <nav aria-label="صفحه‌بندی" className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-3 text-sm text-muted">
        <span>{formatNumber(from)} تا {formatNumber(to)} از {formatNumber(data.total)}</span>
        <div className="flex gap-2">
          <PageLink href={data.page > 1 ? pageHref(data.page - 1) : null}>قبلی</PageLink>
          <PageLink href={data.page < pages ? pageHref(data.page + 1) : null}>بعدی</PageLink>
        </div>
      </nav>
    </>
  );
}

function PageLink({ href, children }: { href: string | null; children: string }) {
  const cls = cn(buttonVariants({ variant: 'secondary' }), 'min-w-20');
  return href ? <Link href={href} className={cls}>{children}</Link> : <span aria-disabled className={cn(cls, 'pointer-events-none opacity-50')}>{children}</span>;
}
