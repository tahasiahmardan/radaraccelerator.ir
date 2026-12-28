'use client';

import { formDefinitionSchema, publishProblems, type FormDefinition, type FormTemplateDetail } from '@radar/contracts';
import { Alert, Button, Dialog, Field, Textarea, cn } from '@radar/ui';
import { Check, CircleAlert, CloudOff, Eye, History, Loader2, PencilRuler, Send, Settings2, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackLink } from '@/components/admin/users/bits';
import { api, type ClientApiError } from '@/lib/client-api';
import { formatNumber } from '@/lib/format';
import { PurposeBadge, TEMPLATES_BASE, TemplateStatusBadge, VersionBadge } from './bits';
import { Canvas } from './canvas';
import { BuilderAside } from './builder-aside';
import { PreviewPanel } from './preview-panel';
import { SettingsPanel } from './settings-panel';
import { VersionsPanel } from './versions-panel';

export type Issues = Record<string, string>;
export type SaveState = 'saved' | 'pending' | 'saving' | 'invalid' | 'error' | 'stale';
export type BuilderTab = 'build' | 'preview' | 'versions' | 'settings';

const TABS: { key: BuilderTab; label: string; icon: typeof Eye }[] = [
  { key: 'build', label: 'ساخت فرم', icon: PencilRuler },
  { key: 'preview', label: 'پیش‌نمایش', icon: Eye },
  { key: 'versions', label: 'نسخه‌ها', icon: History },
  { key: 'settings', label: 'تنظیمات', icon: Settings2 },
];

/**
 * Problems keyed by where they belong: `<fieldId>.<prop>` for a question, `section:<id>.<prop>` for a
 * section and `scoring.<prop>` for the scale. Empty when the draft is valid and can be saved.
 */
export function issuesOf(def: FormDefinition): Issues {
  const r = formDefinitionSchema.safeParse(def);
  if (r.success) return {};
  const out: Issues = {};
  for (const issue of r.error.issues) {
    const p = issue.path;
    let key: string;
    if (p[0] === 'sections' && typeof p[1] === 'number') {
      const s = def.sections[p[1]];
      if (p[2] === 'fields' && typeof p[3] === 'number') key = `${s?.fields[p[3]]?.id}.${p.slice(4).join('.')}`;
      else key = `section:${s?.id}.${p.slice(2).join('.')}`;
    } else key = p.join('.');
    out[key] ??= issue.message;
  }
  return out;
}

export function TemplateBuilder({ template, canManage, initialTab = 'build' }: { template: FormTemplateDetail; canManage: boolean; initialTab?: BuilderTab }) {
  const router = useRouter();
  const [t, setT] = useState(template);
  const [def, setDef] = useState<FormDefinition>(template.draft);
  const [tab, setTab] = useState<BuilderTab>(initialTab);
  const [state, setState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [published, setPublished] = useState<number | null>(null);
  const editable = canManage && t.status === 'active';
  const issues = issuesOf(def);

  // Autosave: the draft is saved shortly after each change once it is valid. One request at a time;
  // changes made while a save is in flight are sent right after it.
  const updatedAt = useRef(template.updatedAt);
  const latest = useRef(def);
  const sent = useRef(JSON.stringify(template.draft));
  const inFlight = useRef<Promise<boolean> | null>(null);
  latest.current = def;

  const flush = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) await inFlight.current;
    const body = JSON.stringify(latest.current);
    if (body === sent.current) {
      setState((s) => (s === 'stale' ? s : 'saved'));
      return true;
    }
    if (Object.keys(issuesOf(latest.current)).length) {
      setState('invalid');
      return false;
    }
    setState('saving');
    setSaveError(null);
    const run = (async () => {
      try {
        const res = await api<FormTemplateDetail>(`/admin/templates/${t.id}/draft`, { method: 'PUT', body: { definition: latest.current, expectedUpdatedAt: updatedAt.current } });
        updatedAt.current = res.updatedAt;
        sent.current = body;
        setT((prev) => ({ ...res, draft: prev.draft }));
        setState(JSON.stringify(latest.current) === body ? 'saved' : 'pending');
        return true;
      } catch (e) {
        const err = e as ClientApiError;
        setState(err.status === 409 ? 'stale' : 'error');
        setSaveError(err.message);
        return false;
      } finally {
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }, [t.id]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!editable || state === 'stale') return;
    setState(Object.keys(issuesOf(def)).length ? 'invalid' : 'pending');
    const timer = setTimeout(() => void flush(), 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def]);

  // A save still pending when the save finishes (typed during the request).
  useEffect(() => {
    if (state !== 'pending' || inFlight.current) return;
    const timer = setTimeout(() => void flush(), 700);
    return () => clearTimeout(timer);
  }, [state, flush]);

  useEffect(() => {
    const unsaved = state === 'pending' || state === 'saving' || state === 'invalid' || state === 'error';
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state]);

  const changedSinceVersion = t.latestVersion === null || t.unpublishedChanges || state !== 'saved';
  const nextVersion = (t.latestVersion ?? 0) + 1;

  return (
    <div className="space-y-5">
      <BackLink href={TEMPLATES_BASE}>قالب‌ها</BackLink>
      {published ? (
        <Alert tone="success" icon={<Check aria-hidden />} title={`نسخه‌ی ${formatNumber(published)} منتشر شد`}>
          برنامه‌ها و فعالیت‌ها از این به بعد می‌توانند این نسخه را به کار ببرند. ویرایش‌های بعدی تا انتشار دوباره روی آن اثری ندارند.
        </Alert>
      ) : null}
      {t.status === 'archived' ? (
        <Alert tone="warning" icon={<TriangleAlert aria-hidden />} title="این قالب بایگانی شده است">
          قالب بایگانی‌شده فقط خواندنی است و در فهرست انتخاب قالب دیده نمی‌شود. برای ویرایش، از «تنظیمات» آن را بازگردانید.
        </Alert>
      ) : null}

      <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold md:text-[28px]">{t.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PurposeBadge purpose={t.purpose} />
            {t.status === 'archived' ? <TemplateStatusBadge status={t.status} /> : <VersionBadge t={{ latestVersion: t.latestVersion, unpublishedChanges: changedSinceVersion }} />}
            {editable ? <SaveIndicator state={state} /> : null}
          </div>
        </div>
        {editable ? (
          <Button variant={changedSinceVersion && tab !== 'settings' && (tab !== 'build' || def.sections.length > 0) ? 'accent' : 'primary'} className="md:shrink-0" onClick={() => setPublishOpen(true)} disabled={!changedSinceVersion}>
            <Send aria-hidden /> انتشار نسخه‌ی {formatNumber(nextVersion)}
          </Button>
        ) : null}
      </header>

      {state === 'stale' ? (
        <Alert tone="danger" icon={<CircleAlert aria-hidden />} title="این قالب جای دیگری تغییر کرده است" action={<Button size="sm" variant="secondary" onClick={() => window.location.reload()}>باز کردن آخرین نسخه</Button>}>
          تغییرهای این صفحه ذخیره نشد تا کار کس دیگری از بین نرود.
        </Alert>
      ) : state === 'error' && saveError ? (
        <Alert tone="danger" icon={<CloudOff aria-hidden />} title="پیش‌نویس ذخیره نشد" action={<Button size="sm" variant="secondary" onClick={() => void flush()}>تلاش دوباره</Button>}>
          {saveError}
        </Alert>
      ) : null}

      <div role="tablist" aria-label="بخش‌های قالب" className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1">
        {TABS.map((x) => {
          const on = x.key === tab;
          return (
            <button
              key={x.key}
              type="button"
              role="tab"
              id={`tab-${x.key}`}
              aria-selected={on}
              aria-controls={`panel-${x.key}`}
              onClick={() => setTab(x.key)}
              className={cn(
                '-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-[15px] font-medium transition-colors',
                on ? 'border-primary text-text-strong' : 'border-transparent text-muted hover:text-text-strong',
              )}
            >
              <x.icon className="size-[18px]" aria-hidden />
              {x.label}
              {x.key === 'versions' && t.versions.length ? <span className="tabular text-xs text-muted">{formatNumber(t.versions.length)}</span> : null}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'build' ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px]">
            <Canvas def={def} setDef={setDef} issues={issues} editable={editable} />
            <BuilderAside def={def} setDef={setDef} issues={issues} editable={editable} template={t} onTab={setTab} />
          </div>
        ) : tab === 'preview' ? (
          <PreviewPanel def={def} onBuild={() => setTab('build')} />
        ) : tab === 'versions' ? (
          <VersionsPanel template={t} />
        ) : (
          <SettingsPanel
            template={t}
            canManage={canManage}
            onSaved={(next) => {
              updatedAt.current = next.updatedAt;
              setT((prev) => ({ ...next, draft: prev.draft }));
              router.refresh();
            }}
            beforeChange={flush}
            updatedAt={() => updatedAt.current}
          />
        )}
      </div>

      <PublishDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        def={def}
        number={nextVersion}
        publish={async (note) => {
          if (!(await flush())) throw { status: 0, message: state === 'invalid' || Object.keys(issuesOf(latest.current)).length ? 'اول ایرادهای مشخص‌شده در فرم را برطرف کنید.' : 'پیش‌نویس ذخیره نشد. دوباره تلاش کنید.' } satisfies ClientApiError;
          const res = await api<FormTemplateDetail>(`/admin/templates/${t.id}/versions`, { method: 'POST', body: { note, expectedUpdatedAt: updatedAt.current } });
          updatedAt.current = res.updatedAt;
          setT((prev) => ({ ...res, draft: prev.draft }));
          setPublished(res.latestVersion);
          setPublishOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const map: Record<SaveState, { icon: typeof Check; text: string; cls: string; spin?: boolean }> = {
    saved: { icon: Check, text: 'پیش‌نویس ذخیره شد', cls: 'text-muted' },
    pending: { icon: Loader2, text: 'در حال ذخیره…', cls: 'text-muted', spin: true },
    saving: { icon: Loader2, text: 'در حال ذخیره…', cls: 'text-muted', spin: true },
    invalid: { icon: CircleAlert, text: 'ذخیره نشد: ایرادها را برطرف کنید', cls: 'text-warning' },
    error: { icon: CloudOff, text: 'ذخیره نشد', cls: 'text-danger' },
    stale: { icon: CircleAlert, text: 'ذخیره متوقف شد', cls: 'text-danger' },
  };
  const s = map[state];
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-1.5 text-[13px]', s.cls)}>
      <s.icon className={cn('size-4', s.spin && 'animate-spin')} aria-hidden />
      {s.text}
    </span>
  );
}

function PublishDialog({ open, onClose, def, number, publish }: { open: boolean; onClose: () => void; def: FormDefinition; number: number; publish: (note: string) => Promise<void> }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problems = publishProblems(def);
  const issues = Object.keys(issuesOf(def)).length;
  useEffect(() => {
    if (open) {
      setError(null);
      setNote('');
    }
  }, [open]);
  const blocked = problems.length > 0 || issues > 0;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={blocked ? 'هنوز نمی‌توان منتشر کرد' : `انتشار نسخه‌ی ${formatNumber(number)}`}
      footer={
        blocked ? (
          <Button variant="secondary" onClick={onClose}>برگشت به فرم</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>انصراف</Button>
            <Button variant="accent"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await publish(note.trim());
                } catch (e) {
                  setError((e as ClientApiError).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              انتشار
            </Button>
          </>
        )
      }
    >
      {blocked ? (
        <ul className="mt-1 list-disc space-y-1 ps-5">
          {problems.map((p) => <li key={p}>{p}</li>)}
          {issues ? <li>{formatNumber(issues)} ایراد در پرسش‌ها مانده است؛ کنار هر کدام نوشته شده.</li> : null}
        </ul>
      ) : (
        <div className="space-y-4">
          <p>نسخه‌ی منتشرشده دیگر تغییر نمی‌کند. فعالیت‌هایی که از آن استفاده کنند، همیشه همین پرسش‌ها و همین وزن‌ها را می‌بینند.</p>
          <Field id="publish-note" label="یادداشت این نسخه" hint="مثلاً چه چیزی نسبت به نسخه‌ی قبل تغییر کرده است." optional>
            <Textarea id="publish-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="min-h-20" />
          </Field>
          {error ? <p role="alert" className="text-[14px] text-danger">{error}</p> : null}
        </div>
      )}
    </Dialog>
  );
}
