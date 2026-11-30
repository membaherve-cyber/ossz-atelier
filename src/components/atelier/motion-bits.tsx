"use client";

// OSSZ ATELIER — shared animation primitives (mobile-app feel, professional
// and subtle). Built on framer-motion; every primitive respects the user's
// prefers-reduced-motion setting via useReducedMotion so animations never
// interfere with accessibility.

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Duration of the standard micro-transition. */
export const DUR = 0.18; // seconds — quick, app-like

/** Page-level transition: subtle fade + 8px upward slide. */
export function PageTransition({ children, keyName }: { children: React.ReactNode; keyName: string }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={keyName}
        initial={reduce ? { opacity: 1 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 1 } : { opacity: 0, y: -4 }}
        transition={{ duration: reduce ? 0 : DUR, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Card entrance: fade + slight rise, staggered by index. */
export function CardRise({
  children,
  index = 0,
  className,
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduce ? 0 : 0.26,
        delay: reduce ? 0 : Math.min(index * 0.05, 0.4),
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {children}
    </motion.div>
  );
}

/** Tap feedback for any pressable element (scale 0.97 + active bg). */
export const pressable = {
  whileTap: { scale: 0.97 },
  transition: { duration: 0.08 },
};

/** Animated number bar (progress) — width animates smoothly. */
export function AnimatedBar({
  value,
  className,
  barClassName,
}: {
  value: number; // 0..100
  className?: string;
  barClassName?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <div className={cn("h-2 rounded-full bg-muted overflow-hidden", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className={cn("h-full rounded-full bg-primary", barClassName)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        transition={{ duration: reduce ? 0 : 0.6, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

/** Row-level entrance for list items (checklists, tables of cards). */
export function ListItemIn({
  children,
  index = 0,
  className,
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.22, delay: reduce ? 0 : Math.min(index * 0.03, 0.3) }}
    >
      {children}
    </motion.div>
  );
}

/** Success pulse used when a checklist item flips to completed. */
export function PulseDone({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      animate={reduce ? undefined : { scale: [1, 1.06, 1] }}
      transition={{ duration: 0.35 }}
    >
      {children}
    </motion.div>
  );
}
