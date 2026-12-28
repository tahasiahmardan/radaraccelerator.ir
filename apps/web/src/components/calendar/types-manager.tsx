'use client';

import { EVENT_TONE_LABELS, EVENT_TONES, type EventTone, type EventTypeView } from '@radar/contracts';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Select } from '@radar/ui';
import { LoaderCircle, Plus, Save } from 'lucide-react';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { toPersianDigits } from '@/lib/format';
import { TONE_DOT } from './tones';

/** Admin › Calendar › event types (calendar spec §5, §7.5): rename, recolour, archive, add. */
export function TypesManager({ initial, editable }: { initial: EventTypeView[]; editable: boolean }) {
  const [types, setTypes] = useState(initial);
  const [saved, setSaved] = useState('');
  const [fresh, setFresh] = useState<{ label: string; tone: EventTone }>({ label: '', tone: 'primary' });
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [busy, setBusy] = useState('');

  async function run(id: string, call: () => Promise<EventTypeView[]>, done: string) {
    setBusy(id);
    setError(null);
    setSaved('');
    try {
      setTypes(await call());
      setSaved(done);
      if (id === 'new') setFresh({ label: '', tone: 'primary' });
    } catch (e) {
      const err = e as ClientApiError;
      setError({ id, message: err.fields?.label ?? err.message });
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      {saved ? <Alert tone="success" title={saved} /> : null}
      <Card className="min-w-0 overflow-hidden p-0">
        <ul className="divide-y divide-border">
          {types.map((t) => <TypeRow key={`${t.id}-${t.label}-${t.tone}-${t.archived}`} t={t} editable={editable} busy={busy === t.id} error={error?.id === t.id ? error.message : ''} onSave={(v) => run(t.id, () => api(`/admin/calendar/types/${t.id}`, { method: 'PUT', body: v }), 'نوع رویداد ذخیره شد.')} />)}
        </ul>
      </Card>
      {editable ? (
        <Card className="p-5 md:p-6">
          <h2 className="text-lg font-semibold">نوع تازه</h2>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void run('new', () => api('/admin/calendar/types', { method: 'POST', body: fresh }), 'نوع رویداد اضافه شد.');
            }}
          >
            <Field id="type-new" label="نام نوع رویداد" required error={error?.id === 'new' ? error.message : undefined} className="flex-1">
              <Input id="type-new" value={fresh.label} maxLength={60} onChange={(e) => setFresh({ ...fresh, label: e.target.value })} />
            </Field>
            <Field id="type-new-tone" label="رنگ" className="sm:w-40">
              <Select id="type-new-tone" value={fresh.tone} onChange={(e) => setFresh({ ...fresh, tone: e.target.value as EventTone })}>
                {EVENT_TONES.map((x) => <option key={x} value={x}>{EVENT_TONE_LABELS[x]}</option>)}
              </Select>
            </Field>
            <Button variant="accent" type="submit" disabled={busy === 'new'} aria-busy={busy === 'new'}>{busy === 'new' ? <LoaderCircle className="animate-spin" aria-hidden /> : <Plus aria-hidden />} افزودن</Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

function TypeRow({ t, editable, busy, error, onSave }: { t: EventTypeView; editable: boolean; busy: boolean; error: string; onSave: (v: { label: string; tone: EventTone; archived: boolean }) => void }) {
  const [label, setLabel] = useState(t.label);
  const [tone, setTone] = useState(t.tone);
  const [archived, setArchived] = useState(t.archived);
  const dirty = label !== t.label || tone !== t.tone || archived !== t.archived;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
      <span className={`hidden size-3 shrink-0 rounded-full md:block ${TONE_DOT[tone]}`} aria-hidden />
      <div className="min-w-0 flex-1">
        {editable ? (
          <>
            <label htmlFor={`type-${t.id}`} className="sr-only">نام نوع رویداد</label>
            <Input id={`type-${t.id}`} value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} aria-invalid={!!error || undefined} />
            {error ? <p className="mt-1 text-[13px] text-danger">{error}</p> : null}
          </>
        ) : (
          <span className="font-medium text-text-strong">{t.label}</span>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
          {t.system ? <Badge tone="primary">نوع اصلی</Badge> : null}
          {t.archived ? <Badge tone="neutral">بایگانی</Badge> : null}
          <span>{`${toPersianDigits(String(t.events))} رویداد`}</span>
        </div>
      </div>
      {editable ? (
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label={`رنگ ${t.label}`} value={tone} onChange={(e) => setTone(e.target.value as EventTone)} className="w-32">
            {EVENT_TONES.map((x) => <option key={x} value={x}>{EVENT_TONE_LABELS[x]}</option>)}
          </Select>
          {t.system ? null : <Checkbox label="بایگانی" checked={archived} onChange={(e) => setArchived(e.target.checked)} />}
          <Button variant="secondary" size="sm" disabled={!dirty || busy} aria-busy={busy} onClick={() => onSave({ label, tone, archived })}>
            {busy ? <LoaderCircle className="animate-spin" aria-hidden /> : <Save aria-hidden />} ذخیره
          </Button>
        </div>
      ) : null}
    </li>
  );
}
