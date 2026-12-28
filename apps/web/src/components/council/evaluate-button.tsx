'use client';

import { Button, buttonVariants } from '@radar/ui';
import { Eye, PenLine } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type ClientApiError } from '@/lib/client-api';
import { councilEvaluationHref } from './bits';

/** Opens the member's own evaluation, starting it first when needed. */
export function EvaluateButton({ applicationId, evaluationId, state, label, size = 'md' }: { applicationId: string; evaluationId: string | null; state: 'not_started' | 'draft' | 'submitted'; label: string; size?: 'sm' | 'md' }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (state === 'submitted' && evaluationId) {
    return (
      <Link href={councilEvaluationHref(evaluationId)} className={buttonVariants({ variant: 'secondary', size })}>
        <Eye className="size-4" aria-hidden />
        ارزیابی من
      </Link>
    );
  }
  const go = async () => {
    if (evaluationId) {
      router.push(councilEvaluationHref(evaluationId));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>(`/council/admission/applications/${applicationId}/evaluation`, { method: 'POST' });
      router.push(councilEvaluationHref(id));
    } catch (e) {
      setError((e as ClientApiError).message);
      setBusy(false);
    }
  };
  const verb = state === 'draft' ? 'ادامه‌ی ارزیابی' : 'ارزیابی';
  return (
    <div className="flex flex-col items-start gap-1">
      <Button size={size} variant={size === 'md' ? 'accent' : state === 'draft' ? 'secondary' : 'primary'} onClick={go} loading={busy} aria-label={`${verb} ${label}`}>
        <PenLine className="size-4" aria-hidden />
        {verb}
      </Button>
      {error ? <span role="alert" className="text-[12.5px] text-danger">{error}</span> : null}
    </div>
  );
}
