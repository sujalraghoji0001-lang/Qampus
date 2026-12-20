'use client';

import { useEffect, useRef } from 'react';

interface CanvasQuestionShieldProps {
  text: string;
  width?: number;
  className?: string;
}

/**
 * Opt-in Mode 1 Anti-DOM-Scraper Text Shield.
 * Renders question text onto a high-DPI HTML5 <canvas> with faint anti-OCR
 * cross-hatching so inline DOM-scraping AI extensions cannot trivially extract text.
 * Pair with per-participant Accessible Semantic Mode override for WCAG 2.1 AA.
 */
export function CanvasQuestionShield({
  text,
  width = 680,
  className = '',
}: CanvasQuestionShieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const padX = 18;
    const padY = 24;
    const fontSize = 22;
    const lineHeight = 32;
    ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;

    // Word wrap
    const maxW = width - padX * 2;
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxW && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const height = Math.max(96, padY * 2 + lines.length * lineHeight);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${width}px`;
    canvas.style.height = 'auto';

    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Faint anti-OCR diagonal cross-hatching
    ctx.strokeStyle = 'rgba(180, 131, 29, 0.08)';
    ctx.lineWidth = 1;
    for (let x = -height; x < width + height; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + height, height);
      ctx.stroke();
    }

    ctx.fillStyle = '#141C2B';
    ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      ctx.fillText(line, padX, padY + i * lineHeight);
    });
  }, [text, width]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Protected quiz question. Ask the host to switch to plain text if you use a screen reader."
      className={`rounded-lg border border-[#D8D1C5] ${className}`}
    />
  );
}

/** Non-obstructive diagonal SVG forensic watermark overlay encoding participant & session details. */
export function ForensicWatermark({
  displayName,
  joinCode,
}: {
  displayName: string;
  joinCode: string;
}) {
  const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const label = `${displayName} · ${joinCode} · ${stamp}`;
  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none opacity-[0.065]"
      aria-hidden="true"
    >
      <div className="grid grid-cols-3 gap-12 -rotate-12 scale-125 py-10">
        {Array.from({ length: 18 }).map((_, idx) => (
          <div key={idx} className="font-mono-tabular text-xs font-semibold text-[#141C2B] whitespace-nowrap">
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
