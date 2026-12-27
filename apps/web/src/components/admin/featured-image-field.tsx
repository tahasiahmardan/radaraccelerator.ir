'use client';

import { FEATURED_IMAGE_MAX_MB, adminFeaturedImageUrl } from '@radar/contracts';
import { Button, Field } from '@radar/ui';
import { ImagePlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiUpload } from '@/lib/client-api';

/** undefined keeps the existing image, null removes it, File replaces it. */
export type FeaturedImageSelection = File | null | undefined;

export async function uploadFeaturedImage(file: FeaturedImageSelection, scope: 'programs' | 'content' = 'programs'): Promise<string | null | undefined> {
  if (!file) return file;
  const meta = await apiUpload<{ id: string }>((scope === 'content' ? '/admin/content/featured-images?' : '/admin/featured-images?') + new URLSearchParams({ name: file.name }), file);
  return meta.id;
}

export function FeaturedImageField({ id = 'featured-image', label = 'تصویر شاخص', currentId, selection, onChange, disabled, scope = 'programs' }: { id?: string; label?: string; currentId?: string | null; selection: FeaturedImageSelection; onChange: (selection: FeaturedImageSelection) => void; disabled?: boolean; scope?: 'programs' | 'content' }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  useEffect(() => {
    if (!selection) { setPreview(null); return; }
    const url = URL.createObjectURL(selection);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selection]);
  const src = selection === undefined && currentId ? (scope === 'content' ? '/api/admin/content/featured-images/' + currentId : adminFeaturedImageUrl(currentId)) : preview;
  return (
    <Field id={id} label={label} optional hint="JPG، PNG یا WebP؛ حداکثر ۵ مگابایت. تصویر هنگام ذخیره ثبت می‌شود." error={error}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="relative flex min-h-[var(--control-h)] min-w-0 flex-1 items-center gap-3 rounded-control border border-border-strong bg-surface px-3 py-1.5 focus-within:border-focus focus-within:ring-[3px] focus-within:ring-focus/25">
          {src ? <img src={src} alt={`پیش‌نمایش ${label}`} className="h-11 w-16 shrink-0 rounded-md border border-border object-cover" /> : <ImagePlus className="size-5 shrink-0 text-muted" aria-hidden />}
          <span className="min-w-0 flex-1 truncate text-sm text-muted" dir={selection ? 'auto' : undefined}>{selection ? selection.name : src ? 'تصویر فعلی' : 'تصویری انتخاب نشده است'}</span>
          {!disabled ? <span className="shrink-0 rounded-md bg-surface-2 px-2.5 py-1.5 text-sm font-medium text-text">{src ? 'تغییر تصویر' : 'انتخاب تصویر'}</span> : null}
          <input id={id} type="file" accept=".jpg,.jpeg,.png,.webp" className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" disabled={disabled || !ready} aria-describedby={id + (error ? '-error' : '-hint')} aria-invalid={!!error} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > FEATURED_IMAGE_MAX_MB * 1024 * 1024) {
              setError('یک تصویر JPG، PNG یا WebP تا ۵ مگابایت انتخاب کنید.');
              return;
            }
            setError(undefined);
            onChange(file);
          }} />
        </div>
        {!disabled && (selection || (selection === undefined && currentId)) ? <Button type="button" variant="secondary" size="sm" onClick={() => { setError(undefined); onChange(null); }}>حذف تصویر</Button> : null}
      </div>
    </Field>
  );
}
