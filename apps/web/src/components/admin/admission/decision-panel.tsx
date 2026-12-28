'use client';

import { COUNCIL_OUTCOME_LABELS, COUNCIL_OUTCOMES, DEFAULT_DECISION_MESSAGES, MAX_CONDITIONS, type AdminApplicantDetail, type ConditionInput, type CouncilOutcome, type HeldStageAction } from '@radar/contracts';
import { Alert, Button, Card, Dialog, Field, Input, Radio, Textarea } from '@radar/ui';
import { Megaphone, Plus, Trash2, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { scoreText } from '@/components/coach/bits';
import { OutcomeBadge } from '@/components/council/outcome';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';

const n = (v: number) => toPersianDigits(String(v));
type Errors = Record<string, string>;

function useSubmit(path: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  async function send(body: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await api(path, { method: 'POST', body });
      router.refresh();
      return true;
    } catch (e) {
      const err = e as ClientApiError;
      setError(err.message);
      setErrors(err.fields ?? {});
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, errors, send, setErrors };
}

function Panel({ title, note, icon, children }: { title: string; note: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="border-primary/40 p-5 md:p-6" id="decision">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-link" aria-hidden>{icon}</span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-0.5 text-[14.5px] leading-7 text-muted">{note}</p>
        </div>
      </div>
      <div className="mt-5 space-y-4">{children}</div>
    </Card>
  );
}

function Confirm({ open, title, children, onClose, onConfirm, busy, label, danger }: { open: boolean; title: string; children: React.ReactNode; onClose: () => void; onConfirm: () => void; busy: boolean; label: string; danger?: boolean }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>انصراف</Button>
          <Button variant={danger ? 'destructive' : 'accent'} onClick={onConfirm} loading={busy}>{label}</Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

/** Held below a stage's cut-off: continue to the next stage, or reject and tell the company (P-41). */
function HeldPanel({ d, base }: { d: AdminApplicantDetail; base: string }) {
  const held = d.held!;
  const [action, setAction] = useState<HeldStageAction>('advance');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState(DEFAULT_DECISION_MESSAGES.rejected(d.program.title));
  const [confirm, setConfirm] = useState(false);
  const { busy, error, errors, send } = useSubmit(`${base}/held`);
  async function go() {
    await send({ action, note, ...(action === 'reject' ? { message } : {}) });
    setConfirm(false);
  }
  return (
    <Panel
      title={`زیر حد نصاب در «${held.label}»`}
      note={`امتیاز ${scoreText(held.score, held.scale)}؛ حد نصاب ${held.passScore === null ? '—' : n(held.passScore)}. متقاضی تا تصمیم شما در همین مرحله می‌ماند.`}
      icon={<Users className="size-5" />}
    >
      {error ? <Alert tone="danger" title="انجام نشد">{error}</Alert> : null}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-text-strong">تصمیم</legend>
        <div className="rounded-control border border-border px-3.5 pb-2.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40">
          <Radio name="held" label="ادامه به مرحله‌ی بعد" className="font-medium text-text-strong" checked={action === 'advance'} onChange={() => setAction('advance')} />
          <p className="ps-8 text-[13px] leading-6 text-muted">ارزیابی ثبت‌شده همان‌طور می‌ماند؛ مرحله‌ی بعد برای ارزیاب‌ها باز می‌شود.</p>
        </div>
        <div className="rounded-control border border-border px-3.5 pb-2.5 has-[:checked]:border-danger has-[:checked]:bg-danger/5">
          <Radio name="held" label="رد درخواست" className="font-medium text-text-strong" checked={action === 'reject'} onChange={() => setAction('reject')} />
          <p className="ps-8 text-[13px] leading-6 text-muted">نتیجه همین حالا به شرکت اعلام می‌شود و می‌تواند در دوره‌های بعد دوباره درخواست دهد.</p>
        </div>
      </fieldset>
      <Field id="held-note" label="دلیل تصمیم (داخلی)" hint="فقط کارکنان برنامه می‌بینند؛ به شرکت نشان داده نمی‌شود." error={errors.note} required>
        <Textarea id="held-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} aria-invalid={!!errors.note || undefined} />
      </Field>
      {action === 'reject' ? (
        <Field id="held-message" label="پیام به شرکت" hint="همین متن در فضای کاری شرکت نشان داده می‌شود." error={errors.message} required>
          <Textarea id="held-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={5} aria-invalid={!!errors.message || undefined} />
        </Field>
      ) : null}
      <div className="flex justify-end">
        <Button variant={action === 'reject' ? 'destructive' : 'accent'} onClick={() => setConfirm(true)} disabled={note.trim().length < 5}>
          {action === 'reject' ? 'رد و اعلام به شرکت' : 'ادامه به مرحله‌ی بعد'}
        </Button>
      </div>
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={go} busy={busy} danger={action === 'reject'} title={action === 'reject' ? 'رد درخواست و اعلام به شرکت؟' : 'ادامه به مرحله‌ی بعد؟'} label={action === 'reject' ? 'رد و اعلام' : 'ادامه'}>
        {action === 'reject' ? 'شرکت پیام شما را همین حالا در فضای کاری‌اش می‌بیند و عضویتش در این برنامه «پذیرفته نشد» ثبت می‌شود. این کار برگشت ندارد.' : 'متقاضی به مرحله‌ی بعد می‌رود و ارزیاب‌های آن مرحله می‌توانند شروع کنند. این تصمیم با نام شما در سابقه ثبت می‌شود.'}
      </Confirm>
    </Panel>
  );
}

/** The council cannot finish (a member is absent): close it with the evaluations submitted so far. */
function CloseCouncilPanel({ d, base }: { d: AdminApplicantDetail; base: string }) {
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const { busy, error, errors, send } = useSubmit(`${base}/close-council`);
  const total = d.council.members.length;
  return (
    <Panel
      title="در انتظار ارزیابی شورا"
      note={`${n(d.council.submitted)} از ${n(total)} عضو ثبت کرده‌اند. نتیجه وقتی همه ثبت کنند خودکار حساب می‌شود. اگر عضوی نمی‌تواند شرکت کند، شورا را با ارزیابی‌های ثبت‌شده ببندید.`}
      icon={<Users className="size-5" />}
    >
      {error ? <Alert tone="danger" title="انجام نشد">{error}</Alert> : null}
      {d.council.submitted ? (
        <>
          <Field id="close-note" label="دلیل (داخلی)" hint="مثلاً «عضو دوم تا پایان ماه در سفر است.»" error={errors.note} required>
            <Textarea id="close-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} aria-invalid={!!errors.note || undefined} />
          </Field>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setConfirm(true)} disabled={note.trim().length < 5}>بستن شورا با ارزیابی‌های ثبت‌شده</Button>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">هنوز هیچ عضوی ارزیابی را ثبت نکرده است؛ بستن شورا بعد از دست‌کم یک ارزیابی ممکن است.</p>
      )}
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={async () => { await send({ note }); setConfirm(false); }} busy={busy} title="بستن شورا؟" label="بستن و حساب نتیجه">
        نتیجه با میانگین {n(d.council.submitted)} ارزیابی ثبت‌شده حساب می‌شود و پیش‌نویس عضوهای دیگر دیگر پذیرفته نمی‌شود. این کار برگشت ندارد.
      </Confirm>
    </Panel>
  );
}

const emptyCondition = (): ConditionInput => ({ title: '', description: '', evidence: '' });

/** Announce the council's outcome to the company; a conditional admission lists its conditions (P-41). */
function AnnouncePanel({ d, base }: { d: AdminApplicantDetail; base: string }) {
  const fixed = d.pendingOutcome;
  const [chosen, setChosen] = useState<CouncilOutcome | null>(fixed);
  const outcome = fixed ?? chosen;
  const [message, setMessage] = useState(outcome ? DEFAULT_DECISION_MESSAGES[outcome](d.program.title) : '');
  const [touched, setTouched] = useState(false);
  const [conditions, setConditions] = useState<ConditionInput[]>([emptyCondition()]);
  const [confirm, setConfirm] = useState(false);
  const { busy, error, errors, send } = useSubmit(`${base}/announce`);

  function pick(o: CouncilOutcome) {
    setChosen(o);
    if (!touched) setMessage(DEFAULT_DECISION_MESSAGES[o](d.program.title));
  }
  const patch = (i: number, p: Partial<ConditionInput>) => setConditions((cs) => cs.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const ready = !!outcome && message.trim().length >= 20 && (outcome !== 'conditional' || conditions.every((c) => c.title.trim().length >= 3 && c.description.trim().length >= 10));

  return (
    <Panel
      title="اعلام نتیجه به شرکت"
      note="نتیجه را میانگین امتیاز شورا و آستانه‌های برنامه تعیین کرده است. پیام را بازبینی کنید؛ با اعلام، شرکت آن را در فضای کاری‌اش می‌بیند و سطحش در برنامه تغییر می‌کند."
      icon={<Megaphone className="size-5" />}
    >
      {error ? <Alert tone="danger" title="انجام نشد">{error}</Alert> : null}
      {fixed ? (
        <div className="flex flex-wrap items-center gap-3 text-[15px]">
          <span className="text-muted">نتیجه:</span>
          <OutcomeBadge outcome={fixed} className="text-sm" />
        </div>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-text-strong">نتیجه <span className="text-danger" aria-hidden>*</span></legend>
          <p className="text-[13px] text-muted">آستانه‌های شورا برای این برنامه تعیین نشده بود؛ نتیجه را بر پایه‌ی میانگین شورا انتخاب کنید. این انتخاب با نام شما ثبت می‌شود.</p>
          <div className="flex flex-wrap gap-2">
            {COUNCIL_OUTCOMES.map((o) => (
              <div key={o} className="rounded-control border border-border px-3.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40">
                <Radio name="outcome" label={COUNCIL_OUTCOME_LABELS[o]} checked={chosen === o} onChange={() => pick(o)} />
              </div>
            ))}
          </div>
          {errors.outcome ? <p className="text-[13px] text-danger">{errors.outcome}</p> : null}
        </fieldset>
      )}

      <Field id="announce-message" label="پیام به شرکت" hint="امتیازها و نظر ارزیاب‌ها هرگز به شرکت نشان داده نمی‌شود؛ فقط همین پیام." error={errors.message} required>
        <Textarea id="announce-message" value={message} onChange={(e) => { setMessage(e.target.value); setTouched(true); }} rows={5} aria-invalid={!!errors.message || undefined} />
      </Field>

      {outcome === 'conditional' ? (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-text-strong">شرط‌های پذیرش <span className="text-danger" aria-hidden>*</span></legend>
          <p className="text-[13px] text-muted">شرکت هر شرط را در فضای کاری‌اش می‌بیند و مدرکش را می‌فرستد؛ کوچ برنامه تأیید می‌کند. با تأیید همه‌ی شرط‌ها، شرکت وارد برنامه می‌شود.</p>
          {errors.conditions ? <p className="text-[13px] text-danger">{errors.conditions}</p> : null}
          <ol className="space-y-3">
            {conditions.map((c, i) => (
              <li key={i} className="space-y-3 rounded-card border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-text-strong">شرط {n(i + 1)}</span>
                  {conditions.length > 1 ? (
                    <Button variant="ghost" size="sm" onClick={() => setConditions((cs) => cs.filter((_, j) => j !== i))} aria-label={`حذف شرط ${n(i + 1)}`}>
                      <Trash2 className="size-4" aria-hidden /> حذف
                    </Button>
                  ) : null}
                </div>
                <Field id={`cond-${i}-title`} label="عنوان" required>
                  <Input id={`cond-${i}-title`} value={c.title} onChange={(e) => patch(i, { title: e.target.value })} maxLength={120} />
                </Field>
                <Field id={`cond-${i}-desc`} label="توضیح" required>
                  <Textarea id={`cond-${i}-desc`} value={c.description} onChange={(e) => patch(i, { description: e.target.value })} rows={3} maxLength={1500} />
                </Field>
                <Field id={`cond-${i}-evidence`} label="مدرک لازم" optional hint="مثلاً «تصویر گواهی استاندارد»">
                  <Input id={`cond-${i}-evidence`} value={c.evidence ?? ''} onChange={(e) => patch(i, { evidence: e.target.value })} maxLength={300} />
                </Field>
              </li>
            ))}
          </ol>
          {conditions.length < MAX_CONDITIONS ? (
            <Button variant="secondary" size="sm" onClick={() => setConditions((cs) => [...cs, emptyCondition()])}>
              <Plus className="size-4" aria-hidden /> افزودن شرط
            </Button>
          ) : null}
        </fieldset>
      ) : null}

      <div className="flex justify-end">
        <Button variant="accent" onClick={() => setConfirm(true)} disabled={!ready}>
          <Megaphone className="size-4" aria-hidden /> اعلام نتیجه
        </Button>
      </div>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={async () => { await send({ message, ...(fixed ? {} : { outcome }), conditions: outcome === 'conditional' ? conditions : [] }); setConfirm(false); }}
        busy={busy}
        title={`اعلام «${outcome ? COUNCIL_OUTCOME_LABELS[outcome] : ''}» به ${d.company.name}؟`}
        label="اعلام نتیجه"
        danger={outcome === 'rejected'}
      >
        {outcome === 'accepted'
          ? 'شرکت شرکت‌کننده‌ی فعال برنامه می‌شود و بخش‌های برنامه برایش باز می‌شود.'
          : outcome === 'conditional'
            ? `شرکت ${n(conditions.length)} شرط را می‌بیند و تا تأیید همه، متقاضی می‌ماند.`
            : 'عضویت شرکت در این برنامه «پذیرفته نشد» ثبت می‌شود و می‌تواند در دوره‌های بعد دوباره درخواست دهد.'}{' '}
        اعلام نتیجه برگشت ندارد.
      </Confirm>
    </Panel>
  );
}

/** The admin's next step on an applicant, if any. */
export function DecisionPanel({ d }: { d: AdminApplicantDetail }) {
  const base = `/admin/programs/${d.program.id}/applicants/${d.applicationId}`;
  if (d.next === 'none') return null;
  if (!d.canManage) {
    return <Alert tone="info" title="فقط مشاهده">تصمیم‌های پذیرش با مدیرانی است که مجوز «مدیریت برنامه‌ها» دارند.</Alert>;
  }
  if (d.next === 'held') return <HeldPanel d={d} base={base} />;
  if (d.next === 'close_council') return <CloseCouncilPanel d={d} base={base} />;
  return <AnnouncePanel d={d} base={base} />;
}
