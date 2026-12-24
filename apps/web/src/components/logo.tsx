import { safeBrandLogoUrl, type BrandLogoSlot, type BrandTokens } from '@radar/contracts';
import { cn } from '@radar/ui';

/** The official brand files are displayed without cropping or recolouring. A missing slot falls back to the symbol and live text. */
export function Logo({ name = 'رادار', tagline, compact = false, onInk = false, className, logos, variant = 'horizontal' }: {
  name?: string; tagline?: string; compact?: boolean; onInk?: boolean; className?: string;
  logos?: BrandTokens['logo']; variant?: BrandLogoSlot;
}) {
  const symbol = safeBrandLogoUrl(logos?.symbol) ?? (compact ? safeBrandLogoUrl(logos?.horizontal) : null);
  const full = !compact ? safeBrandLogoUrl(logos?.[variant]) ?? safeBrandLogoUrl(logos?.horizontal) : null;
  if (full && variant !== 'symbol') return (
    <img src={full} alt={name} className={cn(
      'block w-auto shrink-0 object-contain',
      variant === 'vertical' ? 'h-20 max-w-[180px]' : variant === 'logotype' ? 'h-12 max-w-[200px]' : 'h-10 max-w-[104px] sm:max-w-[176px]',
      className,
    )} />
  );

  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      {symbol ? <img src={symbol} alt={compact ? name : ''} className="size-9 shrink-0 object-contain" /> :
        <span
          className={cn('grid size-9 shrink-0 place-items-center rounded-[10px] border border-dashed text-[9px] leading-none', onInk ? 'border-on-ink/30 text-on-ink/60' : 'border-border-strong text-muted')}
          title="جای لوگو (فایل رسمی هنوز دریافت نشده)"
        >
          لوگو
        </span>}
      {compact ? null : (
        <span className="flex flex-col leading-tight">
          <span className={cn('text-[17px] font-extrabold tracking-tight', onInk ? 'text-on-ink' : 'text-text-strong')}>{name}</span>
          {tagline ? <span className={cn('text-[11px]', onInk ? 'text-on-ink/60' : 'text-muted')}>{tagline}</span> : null}
        </span>
      )}
    </span>
  );
}
