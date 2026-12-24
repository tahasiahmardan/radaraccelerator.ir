'use client';

import { FEATURED_IMAGE_MAX_MB, adminFeaturedImageUrl } from '@radar/contracts';
import { Button, Field } from '@radar/ui';
import { useEffect, useState } from 'react';
import { apiUpload } from '@/lib/client-api';

/** undefined keeps the existing image, null removes it, File replaces it. */
export type FeaturedImageSelection = File | null | undefined;

export async function uploadFeaturedImage(file: FeaturedImageSelection, scope: 'programs' | 'content' = 'programs'): Promise<string | null | undefined> {
  if (!file) return file;
  const meta = await apiUpload<{ id: string }>((scope === 'content' ? '/admin/content/featured-images?' : '/admin/featured-images?') + new URLSearchParams({ name: file.name }), file);
  return meta.id;
}

export function FeaturedImageField({ currentId, selection, onChange, disabled, scope = 'programs' }: { currentId?: string | null; selection: FeaturedImageSelection; onChange: (selection: FeaturedImageSelection) => void; disabled?: boolean; scope?: 'programs' | 'content' }) {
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
    <Field id="featured-image" label="تصویر شاخص" optional hint="JPG، PNG یا WebP؛ حداکثر ۵ مگابایت. تصویر هنگام ذخیره ثبت می‌شود." error={error}>
      {src ? <img src={src} alt="پیش‌نمایش تصویر شاخص" className="mb-3 aspect-video w-full max-w-sm rounded-card border border-border object-cover" /> : null}
      {!disabled ? (
        <div className="flex flex-wrap items-center gap-2">
          <input id="featured-image" type="file" accept=".jpg,.jpeg,.png,.webp" className="max-w-full text-sm" disabled={disabled} onChange={(event) => {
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
          {selection || (selection === undefined && currentId) ? <Button type="button" variant="secondary" size="sm" onClick={() => { setError(undefined); onChange(null); }}>حذف تصویر</Button> : null}
        </div>
      ) : null}
    </Field>
  );
}
