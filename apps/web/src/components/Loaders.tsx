'use client';

/**
 * Three bespoke, zero-dependency inline SVG + CSS animated loading pages
 * (0 KB Lottie/WASM runtime overhead).
 */

/** (a) Joining Lobby / Fetching Quiz: Antique brass chronometer / compass needle */
export function ChronometerLoader({ title }: { title: string }) {
  return (
    <div
      className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center"
      role="status"
      aria-live="polite"
    >
      <svg width="116" height="116" viewBox="0 0 100 100" className="mb-6" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke="#B4831D"
          strokeWidth="2.5"
          className="svg-draw"
        />
        <circle cx="50" cy="50" r="34" fill="none" stroke="#D8D1C5" strokeWidth="1" strokeDasharray="3 5" />
        <line x1="50" y1="8" x2="50" y2="16" stroke="#141C2B" strokeWidth="2" />
        <line x1="50" y1="84" x2="50" y2="92" stroke="#141C2B" strokeWidth="2" />
        <line x1="8" y1="50" x2="16" y2="50" stroke="#141C2B" strokeWidth="2" />
        <line x1="84" y1="50" x2="92" y2="50" stroke="#141C2B" strokeWidth="2" />
        <g className="svg-needle">
          <polygon points="50,18 54,50 50,58 46,50" fill="#1B4332" />
          <circle cx="50" cy="50" r="4.5" fill="#B4831D" stroke="#FAF8F4" strokeWidth="1.5" />
        </g>
      </svg>
      <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--accent-brass-text)] mb-2">
        Getting ready...
      </p>
      <h2 className="font-display text-2xl sm:text-3xl italic text-[var(--ink-primary)] max-w-md">
        {title}
      </h2>
    </div>
  );
}

/** (b) Between-Question Transition Veil (Mode 1): 1.5s animated brass hourglass & ribbon */
export function HourglassVeilLoader({
  questionNumber,
  totalQuestions,
}: {
  questionNumber: number;
  totalQuestions: number;
}) {
  return (
    <div
      className="flex min-h-[72vh] flex-col items-center justify-center px-6 text-center"
      role="status"
      aria-live="assertive"
    >
      <svg width="96" height="112" viewBox="0 0 80 100" className="mb-6" aria-hidden="true">
        <rect x="14" y="10" width="52" height="5" rx="2" fill="#B4831D" />
        <rect x="14" y="85" width="52" height="5" rx="2" fill="#B4831D" />
        <path
          d="M22 15 L58 15 L44 50 L58 85 L22 85 L36 50 Z"
          fill="none"
          stroke="#141C2B"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <polygon points="27,20 53,20 40,44" fill="#B4831D" fillOpacity="0.35" />
        <line x1="40" y1="48" x2="40" y2="62" stroke="#B4831D" strokeWidth="2.5" className="svg-sand" />
        <polygon points="28,82 52,82 40,68" fill="#B4831D" fillOpacity="0.65" />
      </svg>
      <h2 className="font-display text-3xl text-[var(--ink-primary)] mb-2">
        Preparing Question {questionNumber} of {totalQuestions}
      </h2>
      <p className="text-sm text-[var(--ink-secondary)] mb-5">
        Everyone starts at the same time.
      </p>
      <div className="w-64 h-1.5 rounded-full bg-[#E2DDD3] overflow-hidden">
        <div className="h-full bg-[#1B4332] ribbon-progress" />
      </div>
    </div>
  );
}

/** (c) Ballot Sealing / Submission Loader (Mode 2 & Mode 3): Envelope + crimson wax seal stamp */
export function WaxSealEnvelopeLoader({ label = 'Sealing your ballot securely...' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center"
      role="status"
      aria-live="polite"
    >
      <svg width="136" height="112" viewBox="0 0 120 100" className="mb-5" aria-hidden="true">
        <rect
          x="10"
          y="22"
          width="100"
          height="66"
          rx="4"
          fill="#FFFFFF"
          stroke="#141C2B"
          strokeWidth="2.2"
        />
        <path
          d="M10 24 L60 62 L110 24"
          fill="#FAF8F4"
          stroke="#141C2B"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <g className="svg-seal-stamp">
          <circle cx="60" cy="62" r="15" fill="#9B2226" stroke="#6E171A" strokeWidth="2" />
          <circle cx="60" cy="62" r="10.5" fill="none" stroke="#E9D8A6" strokeWidth="1" strokeOpacity="0.8" />
          <path d="M56 62 l3 3 l6 -6" fill="none" stroke="#FAF8F4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
      <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#9B2226] mb-1.5">
        Sending
      </p>
      <h2 className="font-display text-2xl italic text-[var(--ink-primary)]">{label}</h2>
    </div>
  );
}
