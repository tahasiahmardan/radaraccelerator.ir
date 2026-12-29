'use client';

import { createArticleSchema } from '@radar/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';

interface Item {
  article: ReturnType<typeof createArticleSchema.parse>;
  cover?: { name: string; base64: string };
}
type Row = { input: Item; result?: string; done?: boolean };

async function readIssue(file: File): Promise<Row[]> {
  if (file.size > 12 * 1024 * 1024) throw new Error('حجم فایل نباید بیش از ۱۲ مگابایت باشد.');
  const items: unknown = JSON.parse(await file.text());
  if (!Array.isArray(items) || !items.length || items.length > 25) throw new Error('بین ۱ تا ۲۵ مطلب انتخاب کنید.');
  const slugs = new Set<string>();
  return items.map((item, index) => {
    const parsed = createArticleSchema.safeParse(item?.article);
    if (!parsed.success || parsed.data.coverFileId !== undefined || item.expectedUpdatedAt !== undefined || item.input !== undefined) {
      throw new Error('اطلاعات مطلب شماره ' + (index + 1) + ' معتبر نیست.');
    }
    const article = parsed.data;
    if (slugs.has(article.slug)) throw new Error('نشانی تکراری در فایل: ' + article.slug);
    slugs.add(article.slug);
    const cover = item.cover;
    if (cover !== undefined && (!cover || typeof cover.name !== 'string' || typeof cover.base64 !== 'string'
      || !cover.base64.length || cover.base64.length > 699052 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(cover.base64))) {
      throw new Error('تصویر معتبر نیست: ' + article.slug);
    }
    return { input: { article, ...(cover ? { cover: { name: cover.name, base64: cover.base64 } } : {}) } };
  });
}

/** A session-backed client for the exact same API used by schedulers. No browser API key. */
export function ArticleImport() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function review(file: File) {
    setRows([]);
    setBusy(true);
    setMessage('');
    try {
      setRows(await readIssue(file));
    } catch (e) {
      setMessage(e instanceof SyntaxError ? 'ساختار JSON معتبر نیست.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    const next = [...rows];
    for (const [i, row] of rows.entries()) {
      if (row.done) continue;
      try {
        const created = await api<{ slug: string }>('/v1/content/articles', { method: 'POST', body: row.input });
        next[i] = { ...row, result: 'ثبت شد: ' + created.slug, done: true };
      } catch (e) {
        next[i] = { ...row, result: (e as ClientApiError).message || 'خطای ثبت' };
      }
      setRows([...next]);
    }
    setMessage('تعداد ثبت موفق: ' + next.filter((row) => row.done).length + ' از ' + next.length);
    setBusy(false);
    router.refresh();
  }

  return (
    <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-medium">ورود گروهی از طریق API</summary>
      <div className="mt-4 space-y-3 text-sm">
        <p>فایل JSON را انتخاب و وضعیت انتشار هر مطلب را بررسی کنید. موارد تکراری جایگزین نمی‌شوند.</p>
        <label className="block">فایل مطالب (JSON)
          <input className="block max-w-full py-2" type="file" accept=".json,application/json" disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) void review(file);
            }} />
        </label>
        <ol className="space-y-2">{rows.map(({ input: { article: a, cover }, result }) => (
          <li key={a.slug} className="break-words border-t pt-2">
            {a.title} · {a.status === 'draft' ? 'پیش‌نویس' : a.status === 'archived' ? 'بایگانی' :
              new Date(a.publishedAt!).getTime() > Date.now() ? 'زمان‌بندی‌شده' : 'انتشار عمومی'}
            {cover ? ' · با تصویر' : ' · بدون تصویر'} {result && <strong> — {result}</strong>}
          </li>
        ))}</ol>
        {rows.some((row) => !row.done) && (
          <button type="button" className="rounded-lg border px-4 py-2 font-medium" disabled={busy}
            onClick={() => void submit()}>{busy ? 'در حال ثبت…' : 'تأیید و ثبت از طریق API'}</button>
        )}
        <p role="status">{message}</p>
      </div>
    </details>
  );
}
