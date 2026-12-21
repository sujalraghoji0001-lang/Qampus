'use client';

import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';

export type ClassicButtonVariant = 'primary' | 'secondary' | 'brass' | 'crimson' | 'ghost';
export type ClassicButtonSize = 'sm' | 'md' | 'lg';

export interface ClassicButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ClassicButtonVariant;
  size?: ClassicButtonSize;
  loading?: boolean;
  error?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ClassicButtonVariant, string> = {
  primary:
    'bg-[var(--accent-forest)] text-[#FAF8F4] border border-[#0F291E] shadow-[var(--shadow-button)] hover:bg-[var(--accent-forest-hover)]',
  secondary:
    'bg-[var(--bg-linen)] text-[var(--ink-primary)] border border-[var(--border-stone)] shadow-sm hover:border-[var(--accent-brass)]',
  // #141C2B on #B4831D = 5.04:1 (WCAG AA pass); hover #C49228 = 6.09:1
  brass:
    'bg-[#B4831D] text-[#141C2B] border border-[#8A6312] shadow-[0_2px_0_#6B4D0D,0_6px_14px_rgba(180,131,29,0.22)] hover:bg-[#C49228]',
  crimson:
    'bg-[#9B2226] text-[#FAF8F4] border border-[#6E171A] shadow-[0_2px_0_#591214,0_6px_14px_rgba(155,34,38,0.22)] hover:bg-[#821C20]',
  ghost:
    'bg-transparent text-[var(--ink-primary)] border border-transparent hover:bg-black/5',
};

// All sizes meet WCAG 2.2 AA minimum 44px touch target height.
const SIZE_CLASSES: Record<ClassicButtonSize, string> = {
  sm: 'min-h-[44px] px-4 py-2 text-xs rounded-md',
  md: 'min-h-[44px] px-5 py-2.5 text-sm rounded-lg',
  lg: 'min-h-[48px] px-7 py-3 text-base rounded-lg',
};

export function classicButtonClassName({
  variant = 'primary',
  size = 'md',
  error = false,
  className = '',
}: {
  variant?: ClassicButtonVariant;
  size?: ClassicButtonSize;
  error?: boolean;
  className?: string;
} = {}): string {
  return [
    'classic-btn-sheen inline-flex items-center justify-center gap-2 font-medium tracking-tight cursor-pointer select-none',
    'transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out',
    'hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97]',
    'motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B4831D] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]',
    'disabled:opacity-55 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:translate-y-0 disabled:active:scale-100',
    error ? 'classic-btn-error' : '',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * 8-State Tactile Interactive Primitive (0 KB Framer Motion overhead):
 * default, hover (-2px lift + brass sheen), focus, focus-visible (2px brass ring),
 * active (scale 0.97), disabled, loading (inline SVG spinner + sr-only label),
 * and error (CSS horizontal shake). Respects prefers-reduced-motion.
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
    <button
      {...props}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={classicButtonClassName({ variant, size, error, className })}
    >
      {loading && (
        <>
          <span className="sr-only">Loading, </span>
          <svg
            className="h-4 w-4 quill-spin shrink-0"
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
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </>
      )}
      {children}
    </button>
  );
}

export interface ClassicLinkButtonProps extends ComponentProps<typeof Link> {
  variant?: ClassicButtonVariant;
  size?: ClassicButtonSize;
  className?: string;
  children: ReactNode;
}

/**
 * Accessible link styled identically to ClassicButton.
 * Avoids invalid nesting of <button> inside <a> and duplicate tab stops.
 */
export function ClassicLinkButton({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ClassicLinkButtonProps) {
  return (
    <Link {...props} className={classicButtonClassName({ variant, size, className })}>
      {children}
    </Link>
  );
}
