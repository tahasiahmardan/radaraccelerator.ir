import { CONTENT_BLOCK_META } from '@radar/contracts';
import { Card } from '@radar/ui';
import { ChevronLeft, ExternalLink, FileText, Home, Info, LayoutPanelTop, Mail, type LucideIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContentHeader, pageEditHref } from '@/components/admin/content/bits';
import { requireModule } from '@/components/workspace/workspace-route';
import { formatNumber, formatSince } from '@/lib/format';
import { getAdminMessages, getContentBlocks } from '@/lib/server-api';

export const metadata: Metadata = { title: 'وب‌سایت و محتوا' };

const ICONS: Record<string, LucideIcon> = { home: Home, about: Info, services: FileText, contact: Mail, site: LayoutPanelTop };

/** Admin › Website & Content › Pages: every versioned page block of the public site. */
export default async function ContentPagesPage() {
  await requireModule('admin', 'admin.content');
  const [blocks, inbox] = await Promise.all([getContentBlocks().catch(() => null), getAdminMessages({}).catch(() => null)]);
  return (
    <div className="space-y-6">
      <ContentHeader title="وب‌سایت و محتوا" subtitle="متن صفحه‌های سایت عمومی. هر انتشار نسخه‌ی تازه می‌سازد و نسخه‌های قبلی می‌مانند." current="pages" newMessages={inbox?.counts.new} />
      {blocks ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {blocks.map((b) => {
            const meta = CONTENT_BLOCK_META[b.key];
            const Icon = ICONS[b.key] ?? FileText;
            return (
              <li key={b.key}>
                <Card className="group relative flex h-full items-start gap-4 p-5 transition-colors hover:border-border-strong">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-primary-soft text-link"><Icon className="size-5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">
                      <Link href={pageEditHref(b.key)} className="after:absolute after:inset-0 hover:underline">{meta.label}</Link>
                    </h2>
                    <p className="mt-1 text-sm text-muted">{meta.hint}</p>
                    <p className="mt-3 text-xs text-muted">
                      {b.version
                        ? `نسخه‌ی ${formatNumber(b.version)} · ${b.updatedAt ? formatSince(new Date(b.updatedAt)) : ''}${b.updatedBy ? ` · ${b.updatedBy.fullName}` : ''}`
                        : 'هنوز ویرایش نشده؛ متن پیش‌فرض [جای‌گذار] نشان داده می‌شود.'}
                    </p>
                  </div>
                  <div className="relative z-[1] flex items-center gap-1">
                    {meta.path ? (
                      <a href={meta.path} target="_blank" rel="noreferrer" className="grid size-11 place-items-center rounded-control text-muted hover:bg-surface-2" aria-label={`دیدن ${meta.label} در سایت`}>
                        <ExternalLink className="size-4" aria-hidden />
                      </a>
                    ) : null}
                    <ChevronLeft className="size-4 text-muted transition-transform group-hover:-translate-x-0.5" aria-hidden />
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card role="alert" className="px-6 py-14 text-center">
          <div className="font-semibold text-text-strong">فهرست صفحه‌ها بارگذاری نشد</div>
          <p className="mt-1 text-sm text-muted">اتصال را بررسی کنید و صفحه را دوباره باز کنید.</p>
        </Card>
      )}
    </div>
  );
}
