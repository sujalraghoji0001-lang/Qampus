'use client';

import { m } from 'motion/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ClassicButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'> {
  variant?: 'primary' | 'secondary' | 'brass' | 'crimson' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  error?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ClassicButtonProps['variant']>, string> = {
  primary:
    'bg-[var(--accent-forest)] text-[#FAF8F4] border border-[#0F291E] shadow-[var(--shadow-button)] hover:bg-[var(--accent-forest-hover)]',
  secondary:
    'bg-[var(--bg-linen)] text-[var(--ink-primary)] border border-[var(--border-stone)] shadow-sm hover:border-[var(--accent-brass)]',
  brass:
    'bg-[#B4831D] text-[#FAF8F4] border border-[#8A6312] shadow-[0_2px_0_#6B4D0D,0_6px_14px_rgba(180,131,29,0.22)] hover:bg-[#9E7217]',
  crimson:
    'bg-[#9B2226] text-[#FAF8F4] border border-[#6E171A] shadow-[0_2px_0_#591214,0_6px_14px_rgba(155,34,38,0.22)] hover:bg-[#821C20]',
  ghost:
    'bg-transparent text-[var(--ink-primary)] border border-transparent hover:bg-black/5',
};

const SIZE_CLASSES: Record<NonNullable<ClassicButtonProps['size']>, string> = {
  sm: 'px-3.5 py-2 text-xs rounded-md',
  md: 'px-5 py-2.5 text-sm rounded-lg',
  lg: 'px-7 py-3.5 text-base rounded-lg',
};

/**
 * 8-State Tactile Interactive Primitive:
 * default, hover (-2px lift + brass sheen), focus, focus-visible (2px brass ring),
 * active (spring scale 0.97 + reduced shadow), disabled, loading (inline brass quill SVG),
 * and error (horizontal spring shake).
 */
export function ClassicButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  error = false,
  disabled = false,
  className = '',
  children,
  ...props
}: ClassicButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <m.button
      {...props}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      animate={error ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
      whileHover={!isDisabled ? { y: -2 } : undefined}
      whileTap={!isDisabled ? { scale: 0.97, y: 0 } : undefined}
      transition={{
        type: 'spring',
        stiffness: 420,
        damping: 28,
        x: { type: 'tween', duration: 0.36, ease: 'easeInOut' },
      }}
      className={[
        'classic-btn-sheen inline-flex items-center justify-center gap-2 font-medium tracking-tight cursor-pointer select-none',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B4831D] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
    >
      {loading && (
        <svg
          className="h-4 w-4 quill-spin"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="2.5"
          />
          <path
            d="M12 3a9 9 0 0 1 9 9"
            stroke="#E9D8A6"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      )}
      {children}
    </m.button>
  );
}
