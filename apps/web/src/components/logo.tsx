import { brandLogoPair, type BrandLogoVariant, type BrandTokens } from '@radar/contracts';
import { cn } from '@radar/ui';

/** CSS follows the root theme before hydration, including changes to the system preference. */
function LogoImage({ pair, alt, className, forceDark }: { forceDark: boolean; pair: NonNullable<ReturnType<typeof brandLogoPair>>; alt: string; className: string }) {
  if (forceDark) return <img src={pair.dark} alt={alt} className={className} />;
  if (pair.light === pair.dark) return <img src={pair.light} alt={alt} className={className} />;
  return (
    <>
      <img data-logo-theme="light" src={pair.light} alt={alt} className={className} />
      <img data-logo-theme="dark" src={pair.dark} alt={alt} className={className} />
    </>
  );
}

/** The official brand files are displayed without cropping or recolouring. A missing slot falls back to the symbol and live text. */
export function Logo({ name = 'رادار', tagline, compact = false, onInk = false, forceDark = false, className, logos, variant = 'horizontal' }: {
  name?: string; tagline?: string; compact?: boolean; onInk?: boolean; forceDark?: boolean; className?: string;
  logos?: BrandTokens['logo']; variant?: BrandLogoVariant;
}) {
  const horizontal = brandLogoPair(logos, 'horizontal');
  const symbol = brandLogoPair(logos, 'symbol') ?? (compact ? horizontal : null);
  const full = !compact && variant !== 'symbol' ? brandLogoPair(logos, variant) ?? horizontal : null;
  if (full) return (
    <LogoImage forceDark={forceDark} pair={full} alt={name} className={cn(
      'block w-auto shrink-0 object-contain',
      variant === 'vertical' ? 'h-[100px] max-w-[225px]' : variant === 'logotype' ? 'h-[60px] max-w-[250px]' : 'h-[50px] max-w-[130px] sm:max-w-[220px]',
      className,
    )} />
  );

  return (
    <span className={cn('inline-flex max-w-full items-center gap-2.5', className)}>
      {symbol ? <LogoImage forceDark={forceDark} pair={symbol} alt={compact ? name : ''} className="size-[45px] shrink-0 object-contain" /> :
        <span
          className={cn('grid size-[45px] shrink-0 place-items-center rounded-[10px] border border-dashed text-[9px] leading-none', onInk ? 'border-on-ink/30 text-on-ink/60' : 'border-border-strong text-muted')}
          title="جای لوگو (فایل رسمی هنوز دریافت نشده)"
        >
          لوگو
        </span>}
      {compact ? null : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className={cn('truncate text-[17px] font-extrabold tracking-tight', onInk ? 'text-on-ink' : 'text-text-strong')}>{name}</span>
          {tagline ? <span className={cn('truncate text-[11px]', onInk ? 'text-on-ink/60' : 'text-muted')}>{tagline}</span> : null}
        </span>
      )}
    </span>
  );
}
