import type { FormTemplateRow } from '@radar/contracts';
import { buttonVariants, StatePanel, Table, TBody, TD, TH, THead, TR } from '@radar/ui';
import { ChevronLeft, ClipboardList, SearchX } from 'lucide-react';
import Link from 'next/link';
import { formatNumber, formatSince } from '@/lib/format';
import { PurposeBadge, templateHref, TEMPLATES_BASE, TemplateStatusBadge, VersionBadge } from './bits';

const questions = (n: number) => (n ? `${formatNumber(n)} پرسش` : 'بدون پرسش');

/** Templates as a table on wide screens and stacked rows on phones; each opens the builder. */
export function TemplateList({ items, filtered, canManage }: { items: FormTemplateRow[]; filtered: boolean; canManage: boolean }) {
  if (!items.length) {
    return filtered ? (
      <StatePanel
        className="py-14"
        icon={<SearchX aria-hidden />}
        title="قالبی با این مشخصات پیدا نشد"
        description="جست‌وجو، کاربرد یا وضعیت را تغییر دهید."
        action={<Link href={TEMPLATES_BASE} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>پاک کردن فیلترها</Link>}
      />
    ) : (
      <StatePanel
        className="py-14"
        icon={<ClipboardList aria-hidden />}
        title="هنوز قالبی ساخته نشده است"
        description="فرم درخواست، فرم ارزیابی یا گزارش را یک بار بسازید و در برنامه‌ها و فعالیت‌ها دوباره به کار ببرید."
        action={canManage ? <Link href={`${TEMPLATES_BASE}/new`} className={buttonVariants({ variant: 'accent', size: 'sm' })}>ساخت اولین قالب</Link> : undefined}
      />
    );
  }
  return (
    <>
      <div className="hidden lg:block">
        <Table aria-label="قالب‌ها">
          <THead>
            <tr>
              <TH>قالب</TH>
              <TH>کاربرد</TH>
              <TH>نسخه</TH>
              <TH>وضعیت</TH>
              <TH><span className="sr-only">باز کردن</span></TH>
            </tr>
          </THead>
          <TBody>
            {items.map((t) => (
              <TR key={t.id} className="group relative hover:bg-surface-2/60">
                <TD className="max-w-[380px]">
                  <Link href={templateHref(t.id)} className="font-medium text-text-strong after:absolute after:inset-0 hover:underline">{t.name}</Link>
                  <div className="mt-0.5 truncate text-xs text-muted">{questions(t.fieldCount)}، ویرایش {formatSince(new Date(t.updatedAt))}</div>
                </TD>
                <TD><PurposeBadge purpose={t.purpose} /></TD>
                <TD><VersionBadge t={t} /></TD>
                <TD><TemplateStatusBadge status={t.status} /></TD>
                <TD className="w-10 text-end text-muted"><ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden /></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <ul className="divide-y divide-border lg:hidden" aria-label="قالب‌ها">
        {items.map((t) => (
          <li key={t.id}>
            <Link href={templateHref(t.id)} className="block px-4 py-4 hover:bg-surface-2/60">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 font-medium text-text-strong">{t.name}</span>
                {t.status === 'archived' ? <TemplateStatusBadge status={t.status} /> : <VersionBadge t={t} />}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <PurposeBadge purpose={t.purpose} />
                <span>{questions(t.fieldCount)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
