'use client';

import { addMemberSchema, MEMBER_ROLE_LABELS, type TeamMember, type TeamView } from '@radar/contracts';
import { Alert, Avatar, Badge, Button, Card, Dialog, Field, Input } from '@radar/ui';
import { Pencil, Phone, Trash2, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatJalaliDate, toPersianDigits } from '@/lib/format';

type Mode = { kind: 'add' } | { kind: 'edit'; member: TeamMember } | { kind: 'remove'; member: TeamMember } | null;
const phone = (m: string) => toPersianDigits(`${m.slice(0, 4)} ${m.slice(4, 7)} ${m.slice(7)}`);

/**
 * Team management (Company spec §13.2 B). The owner adds members by mobile number, sets each one's role in
 * the team and removes them; members see the team. Removal keeps the record for history (P-32).
 */
export function TeamManager({ team }: { team: TeamView }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState({ fullName: '', mobile: '', title: '' });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const full = team.members.length >= team.max;

  const open = (m: Mode) => {
    setMode(m);
    setErrors({});
    setError(null);
    setDraft(m?.kind === 'edit' ? { fullName: m.member.fullName, mobile: m.member.mobile, title: m.member.title ?? '' } : { fullName: '', mobile: '', title: '' });
  };

  async function submit() {
    if (!mode) return;
    setError(null);
    if (mode.kind === 'add') {
      const parsed = addMemberSchema.safeParse(draft);
      if (!parsed.success) {
        const e: Record<string, string> = {};
        for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
        return setErrors(e);
      }
    }
    setBusy(true);
    try {
      if (mode.kind === 'add') await api('/workspace/company/team', { method: 'POST', body: draft });
      else if (mode.kind === 'edit') await api(`/workspace/company/team/${mode.member.id}`, { method: 'PUT', body: { title: draft.title } });
      else await api(`/workspace/company/team/${mode.member.id}`, { method: 'DELETE' });
      setNotice(mode.kind === 'add' ? `${draft.fullName.trim()} به تیم اضافه شد.` : mode.kind === 'edit' ? 'نقش ذخیره شد.' : `${mode.member.fullName} از تیم برداشته شد.`);
      setMode(null);
      router.refresh();
    } catch (err) {
      const x = err as ClientApiError;
      if (x.fields) setErrors(x.fields);
      else setError(x.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        {notice ? <Alert tone="success" title={notice} /> : null}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold">اعضای تیم</h2>
              <p className="text-sm text-muted">{`${toPersianDigits(String(team.members.length))} نفر از حداکثر ${toPersianDigits(String(team.max))}`}</p>
            </div>
            {team.canManage ? (
              <Button variant="accent" onClick={() => open({ kind: 'add' })} disabled={full}>
                <UserPlus aria-hidden /> افزودن عضو
              </Button>
            ) : null}
          </div>
          <ul className="divide-y divide-border" aria-label="اعضای تیم">
            {team.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                <Avatar name={m.fullName} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-text-strong">{m.fullName}</span>
                    {m.isYou ? <span className="text-xs text-muted">(شما)</span> : null}
                    <Badge tone={m.role === 'owner' ? 'primary' : 'neutral'}>{MEMBER_ROLE_LABELS[m.role]}</Badge>
                    {m.pending ? <Badge tone="warning" dot>هنوز وارد نشده</Badge> : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                    <span>{m.title ?? 'نقش در تیم ثبت نشده'}</span>
                    <a href={`tel:${m.mobile}`} dir="ltr" className="inline-flex items-center gap-1.5 hover:text-link">
                      <Phone className="size-3.5" aria-hidden />
                      {phone(m.mobile)}
                    </a>
                  </div>
                </div>
                {team.canManage ? (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => open({ kind: 'edit', member: m })} aria-label={`ویرایش نقش ${m.fullName}`}><Pencil aria-hidden /></Button>
                    {m.role !== 'owner' ? (
                      <Button size="sm" variant="ghost" onClick={() => open({ kind: 'remove', member: m })} aria-label={`برداشتن ${m.fullName} از تیم`}><Trash2 aria-hidden /></Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
        {team.members.length === 1 && team.canManage ? (
          <p className="px-1 text-sm leading-7 text-muted">هنوز فقط شما در تیم هستید. هم‌تیمی‌ها را اضافه کنید تا هر کدام با موبایل خودشان وارد فضای کاری شوند و کارها را با هم پیش ببرید.</p>
        ) : null}
      </div>

      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <Card className="p-5 text-[14.5px] leading-7">
          <h2 className="font-semibold">دسترسی اعضا</h2>
          <dl className="mt-3 space-y-3">
            <div>
              <dt className="font-medium text-text-strong">{MEMBER_ROLE_LABELS.owner}</dt>
              <dd className="text-muted">همه‌ی بخش‌ها، به‌علاوه‌ی افزودن و برداشتن اعضا.</dd>
            </div>
            <div>
              <dt className="font-medium text-text-strong">{MEMBER_ROLE_LABELS.member}</dt>
              <dd className="text-muted">همه‌ی بخش‌های فضای کاری شرکت؛ بدون مدیریت اعضا.</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-muted">هر عضو با شماره‌ی موبایل خودش و کد یک‌بارمصرف وارد می‌شود. رمز عبور مشترک لازم نیست.</p>
        </Card>
      </aside>

      <Dialog
        open={mode?.kind === 'add' || mode?.kind === 'edit'}
        onClose={() => setMode(null)}
        title={mode?.kind === 'edit' ? `نقش ${mode.member.fullName}` : 'افزودن عضو تیم'}
        className="w-[min(520px,calc(100vw-32px))]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode(null)}>انصراف</Button>
            <Button variant="accent" loading={busy} onClick={() => void submit()}>{mode?.kind === 'edit' ? 'ذخیره' : 'افزودن'}</Button>
          </>
        }
      >
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {mode?.kind === 'add' ? (
            <>
              <Field id="m-name" label="نام و نام خانوادگی" required error={errors.fullName}>
                <Input id="m-name" autoComplete="off" value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} aria-invalid={!!errors.fullName || undefined} />
              </Field>
              <Field id="m-mobile" label="شماره‌ی موبایل" required error={errors.mobile} hint="عضو با همین شماره وارد فضای کاری می‌شود.">
                <Input id="m-mobile" type="tel" dir="ltr" inputMode="tel" className="text-start" placeholder={toPersianDigits('09123456789')} value={draft.mobile} onChange={(e) => setDraft({ ...draft, mobile: e.target.value })} aria-invalid={!!errors.mobile || undefined} />
              </Field>
            </>
          ) : null}
          <Field id="m-title" label="نقش در تیم" optional error={errors.title} hint="مثلاً مدیر بازرگانی یا مسئول صادرات.">
            <Input id="m-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </Field>
          {error ? <Alert tone="danger" title={error} /> : null}
          <button type="submit" hidden />
        </form>
      </Dialog>

      <Dialog
        open={mode?.kind === 'remove'}
        onClose={() => setMode(null)}
        title="برداشتن از تیم"
        className="w-[min(480px,calc(100vw-32px))]"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode(null)}>انصراف</Button>
            <Button variant="destructive" loading={busy} onClick={() => void submit()}>برداشتن</Button>
          </>
        }
      >
        {mode?.kind === 'remove' ? (
          <div className="space-y-3 text-[15px] leading-7">
            <p>{`${mode.member.fullName} دیگر به فضای کاری شرکت دسترسی ندارد. کارهایی که انجام داده و سابقه‌ی عضویتش حفظ می‌شود.`}</p>
            <p className="text-sm text-muted">{`عضو از ${formatJalaliDate(new Date(mode.member.addedAt), { dateStyle: 'medium' })}`}</p>
            {error ? <Alert tone="danger" title={error} /> : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
