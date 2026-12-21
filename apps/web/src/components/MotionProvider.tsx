'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Lazily loads Motion DOM animation features on demand so static pages
 * (like the landing page) do not pay upfront JS hydration cost.
 */
const loadMotionFeatures = () => import('motion/react').then((mod) => mod.domAnimation);

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadMotionFeatures}>{children}</LazyMotion>
    </MotionConfig>
  );
}
