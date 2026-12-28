'use client';

import { type OrderQuote, type OrderView } from '@radar/contracts';
import { Alert, Button, Dialog, Field, Input } from '@radar/ui';
import { CreditCard, LoaderCircle, Printer, RefreshCw, TicketPercent, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatToman } from '@/lib/format';
import { companyOrderHref } from './paths';

const Spin = () => <LoaderCircle className="animate-spin" aria-hidden />;
const key = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function Breakdown({ b, code }: { b: OrderQuote['breakdown']; code?: string | null }) {
  return (
    <dl className="space-y-2 text-[15px]">
      <Row label="قیمت دوره" value={formatToman(b.baseIrr)} />
      {b.discountIrr ? <Row label={code ? `تخفیف (${code})` : 'تخفیف'} value={`− ${formatToman(b.discountIrr)}`} tone="success" /> : null}
      {b.charges.map((c) => <Row key={c.label} label={`${c.label} (${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(c.percentBp / 100)}٪)`} value={`+ ${formatToman(c.amountIrr)}`} />)}
      <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
        <dt className="font-semibold text-text-strong">مبلغ قابل پرداخت</dt>
        <dd className="text-xl font-bold tabular text-text-strong">{formatToman(b.totalIrr)}</dd>
      </div>
    </dl>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'success' }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={tone === 'success' ? 'tabular text-success' : 'tabular text-text'}>{value}</dd>
    </div>
  );
}

/** Buy page: apply a discount code (checked by the server), then place the order and get the proforma. */
export function BuyPanel({ initial }: { initial: OrderQuote }) {
  const router = useRouter();
  const [quote, setQuote] = useState(initial);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'code' | 'order' | null>(null);
  async function apply(next: string) {
    setBusy('code');
    setCodeError('');
    setError('');
    try {
      const q = await api<OrderQuote>('/workspace/company/finance/quote', { method: 'POST', body: { courseId: initial.courseId, code: next } });
      setQuote(q);
      if (q.discount && !q.discount.applied) setCodeError(q.discount.message ?? 'این کد قابل استفاده نیست.');
    } catch (x) {
      setError((x as ClientApiError).message);
    } finally {
      setBusy(null);
    }
  }
  async function order() {
    setBusy('order');
    setError('');
    try {
      const applied = quote.discount?.applied ? quote.discount.code : '';
      const o = await api<OrderView>('/workspace/company/finance/orders', { method: 'POST', body: { courseId: initial.courseId, code: applied } });
      router.push(companyOrderHref(o.id));
    } catch (x) {
      const e = x as ClientApiError;
      setError(e.message);
      if (e.fields?.code) setCodeError(e.fields.code);
      setBusy(null);
    }
  }
  const applied = quote.discount?.applied ? quote.discount.code : null;
  return (
    <div className="space-y-5">
      {error ? <Alert tone="danger" title={error} /> : null}
      <div>
        {applied ? (
          <div className="flex items-center justify-between gap-3 rounded-[12px] border border-transparent bg-success-soft px-4 py-3 text-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-text"><TicketPercent className="size-4 shrink-0 text-success" aria-hidden /> کد <span dir="ltr" className="font-semibold whitespace-nowrap">{applied}</span> اعمال شد.</span>
            <Button variant="ghost" size="sm" className="shrink-0" onClick={() => { setCode(''); void apply(''); }} aria-label="برداشتن کد تخفیف"><X aria-hidden /> برداشتن</Button>
          </div>
        ) : (
          <Field id="buy-code" label="کد تخفیف" optional error={codeError}>
            <div className="flex gap-2">
              <Input id="buy-code" dir="ltr" className="min-w-0 flex-1 text-start uppercase" value={code} onChange={(e) => { setCode(e.target.value); setCodeError(''); }} onKeyDown={(e) => { if (e.key === 'Enter' && code.trim()) void apply(code); }} />
              <Button variant="secondary" disabled={!code.trim() || busy !== null} aria-busy={busy === 'code'} onClick={() => apply(code)}>{busy === 'code' ? <Spin /> : null} اعمال</Button>
            </div>
          </Field>
        )}
      </div>
      <Breakdown b={quote.breakdown} code={applied} />
      <Button variant="accent" className="w-full" size="lg" disabled={busy !== null} aria-busy={busy === 'order'} onClick={order}>{busy === 'order' ? <Spin /> : null} ثبت سفارش و صدور پیش‌فاکتور</Button>
      <p className="text-center text-[13px] leading-6 text-muted">مبلغ نهایی در سرور حساب می‌شود و تا پایان مهلت سفارش ثابت می‌ماند. پرداخت در قدم بعد و از درگاه بانکی انجام می‌شود.</p>
    </div>
  );
}

/** Order page actions: pay online (one attempt per click), cancel an unpaid order. */
export function OrderActions({ order }: { order: OrderView }) {
  const router = useRouter();
  const [busy, setBusy] = useState<'pay' | 'cancel' | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  async function pay() {
    setBusy('pay');
    setError('');
    try {
      const r = await api<{ redirectUrl: string }>(`/workspace/company/finance/orders/${order.id}/pay`, { method: 'POST', body: { idempotencyKey: key() } });
      window.location.assign(r.redirectUrl);
    } catch (x) {
      setError((x as ClientApiError).message);
      setBusy(null);
    }
  }
  async function cancel() {
    setBusy('cancel');
    setError('');
    try {
      await api<OrderView>(`/workspace/company/finance/orders/${order.id}/cancel`, { method: 'POST', body: { version: order.version } });
      setConfirm(false);
      router.refresh();
    } catch (x) {
      setError((x as ClientApiError).message);
    } finally {
      setBusy(null);
    }
  }
  if (!order.canPay && !order.canCancel && !order.payBlocked) return null;
  const retry = order.payments.some((p) => p.status === 'failed' || p.status === 'cancelled');
  return (
    <div className="space-y-3">
      {error ? <Alert tone="danger" title={error} /> : null}
      {order.payBlocked ? <Alert tone="warning" title="پرداخت آنلاین در دسترس نیست">{order.payBlocked}</Alert> : null}
      {order.canPay ? (
        <Button variant="accent" className="w-full" size="lg" disabled={busy !== null} aria-busy={busy === 'pay'} onClick={pay}>
          {busy === 'pay' ? <Spin /> : <CreditCard aria-hidden />} {retry ? 'پرداخت دوباره' : 'پرداخت آنلاین'} {formatToman(order.breakdown.totalIrr)}
        </Button>
      ) : null}
      {order.canCancel ? (
        <Button variant="ghost" className="w-full" disabled={busy !== null} onClick={() => setConfirm(true)}>لغو سفارش</Button>
      ) : null}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="سفارش لغو شود؟"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>بازگشت</Button>
            <Button variant="destructive" disabled={busy !== null} aria-busy={busy === 'cancel'} onClick={cancel}>{busy === 'cancel' ? <Spin /> : null} لغو سفارش</Button>
          </>
        }
      >
        <p className="text-[15px] leading-7 text-text">پیش‌فاکتور {order.proformaNumber} باطل می‌شود. هر وقت خواستید می‌توانید دوباره سفارش دهید؛ قیمت آن روز حساب می‌شود.</p>
      </Dialog>
    </div>
  );
}

/** Asks the gateway again about an attempt whose result is not known yet. */
export function RecheckButton({ orderId, paymentId }: { orderId: string; paymentId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        aria-busy={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            await api<OrderView>(`/workspace/company/finance/orders/${orderId}/payments/${paymentId}/verify`, { method: 'POST' });
            router.refresh();
          } catch (x) {
            setError((x as ClientApiError).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Spin /> : <RefreshCw aria-hidden />} بررسی دوباره
      </Button>
      {error ? <span className="text-[13px] text-danger">{error}</span> : null}
    </span>
  );
}

export function PrintButton() {
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <Printer aria-hidden /> چاپ یا ذخیره‌ی PDF
    </Button>
  );
}

type Bank = { authority: string; amountIrr: number; status: string; description: string; callbackUrl: string };

/** The test gateway's payment page: the simulated bank. No card details are asked for or stored. */
export function TestBank({ bank }: { bank: Bank }) {
  const [busy, setBusy] = useState<'paid' | 'cancelled' | null>(null);
  const [error, setError] = useState('');
  async function settle(outcome: 'paid' | 'cancelled') {
    setBusy(outcome);
    setError('');
    try {
      const r = await api<{ callbackUrl: string }>(`/payments/test-gateway/${bank.authority}`, { method: 'POST', body: { outcome } });
      window.location.assign(r.callbackUrl);
    } catch (x) {
      setError((x as ClientApiError).message);
      setBusy(null);
    }
  }
  if (bank.status !== 'pending') {
    return (
      <div className="space-y-4 text-center">
        <p className="text-[15px] text-text">{bank.status === 'paid' ? 'این پرداخت انجام شده است.' : 'این پرداخت لغو شده است.'}</p>
        <a href={bank.callbackUrl} className="inline-flex h-11 items-center rounded-[10px] border border-border-strong px-5 text-[15px] font-medium text-text hover:bg-surface-2">بازگشت به رادار</a>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {error ? <Alert tone="danger" title={error} /> : null}
      <Button className="w-full" size="lg" disabled={busy !== null} aria-busy={busy === 'paid'} onClick={() => settle('paid')}>{busy === 'paid' ? <Spin /> : null} پرداخت موفق (آزمایشی)</Button>
      <Button variant="secondary" className="w-full" disabled={busy !== null} aria-busy={busy === 'cancelled'} onClick={() => settle('cancelled')}>{busy === 'cancelled' ? <Spin /> : null} انصراف از پرداخت</Button>
    </div>
  );
}
