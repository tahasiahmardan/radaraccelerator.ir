import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,text-decoration-color] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[18px] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-primary hover:bg-[color-mix(in_oklab,var(--color-primary)_88%,black)]',
        /** Reserve for the main action in a decision, not every primary button. */
        accent: 'bg-accent text-on-accent hover:bg-[color-mix(in_oklab,var(--color-accent)_88%,black)]',
        secondary: 'border border-border-strong bg-surface text-text hover:bg-surface-2',
        ghost: 'text-text hover:bg-surface-2',
        /** Geometric direction (D-12): black call-to-action on a primary-blue block. */
        ink: 'bg-text-strong text-bg hover:bg-[color-mix(in_oklab,var(--color-text-strong)_85%,var(--color-bg))]',
        'ink-outline': 'border-2 border-text-strong text-text-strong hover:bg-text-strong hover:text-bg',
        destructive: 'bg-danger text-on-danger hover:bg-[color-mix(in_oklab,var(--color-danger)_88%,black)]',
        link: 'text-link underline decoration-transparent underline-offset-4 hover:decoration-current px-0 h-auto',
      },
      size: {
        md: 'h-[var(--control-h)] px-5 text-[15px]',
        sm: 'h-9 px-3 text-sm',
        lg: 'h-12 px-6 text-base font-semibold',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({ className, variant, size, loading, disabled, children, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : null}
      {children}
    </button>
  );
}
