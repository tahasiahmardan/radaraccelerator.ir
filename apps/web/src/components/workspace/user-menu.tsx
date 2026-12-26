'use client';

import { WORKSPACE_BASE_PATH, WORKSPACE_LABEL, type Me, type WorkspaceKey } from '@radar/contracts';
import { cn } from '@radar/ui';
import { ArrowLeftRight, ChevronDown, LifeBuoy, LogOut, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { COMPANY_SUPPORT } from '@/components/support/paths';
import { api } from '@/lib/client-api';

export function UserMenu({ me, current }: { me: Me; current: WorkspaceKey }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function logout() {
    setBusy(true);
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  }

  const others = me.workspaces.filter((w) => w !== current);
  const initials = me.fullName.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('‌');

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 items-center gap-2 rounded-control ps-1 pe-2 transition-colors duration-300 hover:bg-surface-2"
      >
        <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-[13px] font-bold text-link">{initials}</span>
        <span className="hidden max-w-40 truncate text-sm font-medium md:block">{me.fullName}</span>
        <ChevronDown className="size-4 text-muted" aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute end-0 top-12 z-40 w-72 rounded-card border border-border bg-surface p-2 shadow-pop">
          <div className="border-b border-border px-3 pb-3 pt-2">
            <div className="truncate font-semibold text-text-strong">{me.fullName}</div>
            <div className="text-sm text-muted" dir="ltr" style={{ textAlign: 'right' }}>{me.mobile}</div>
            {me.company ? <div className="mt-1 truncate text-sm text-muted">{me.company.name}</div> : null}
          </div>
          {others.length > 0 ? (
            <div className="border-b border-border py-2">
              <div className="px-3 pb-1 text-xs text-muted">رفتن به فضای دیگر</div>
              {others.map((w) => (
                <Link key={w} role="menuitem" href={WORKSPACE_BASE_PATH[w]} className={item} onClick={() => setOpen(false)}>
                  <ArrowLeftRight className="size-4 text-muted" aria-hidden />
                  {WORKSPACE_LABEL[w]}
                </Link>
              ))}
            </div>
          ) : null}
          <div className="pt-2">
            <Link role="menuitem" href="/account/security" className={item} onClick={() => setOpen(false)}>
              <UserRound className="size-4" aria-hidden />
              تنظیمات حساب
            </Link>
            {current === 'company' ? (
              <Link role="menuitem" href={COMPANY_SUPPORT} className={item} onClick={() => setOpen(false)}>
                <LifeBuoy className="size-4 text-muted" aria-hidden />
                راهنما و پشتیبانی
              </Link>
            ) : (
              <span role="menuitem" aria-disabled className={cn(item, 'cursor-default text-muted')}>
                <LifeBuoy className="size-4" aria-hidden />
                راهنما و پشتیبانی
                <span className="ms-auto text-xs">به‌زودی</span>
              </span>
            )}
            <button type="button" role="menuitem" onClick={logout} disabled={busy} className={cn(item, 'w-full text-danger')}>
              <LogOut className="size-4" aria-hidden />
              {busy ? 'در حال خروج…' : 'خروج از حساب'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const item = 'flex h-10 items-center gap-2.5 rounded-[8px] px-3 text-sm transition-colors duration-300 hover:bg-surface-2';
