import type { Variants, Transition } from 'framer-motion';

// Minimal, enterprise-grade easing — short, subtle, never flashy.
export const easeOut: Transition = { duration: 0.35, ease: [0.22, 1, 0.36, 1] };
export const springSoft: Transition = { type: 'spring', stiffness: 300, damping: 30 };

// Page transition (used by DashboardLayout)
export const pageVariants: Variants = {
  hidden:  { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } },
  exit:    { opacity: 0, transition: { duration: 0.15 } },
};

// Staggered container + items (grids, lists)
export const staggerContainer = (stagger = 0.05, delayChildren = 0): Variants => ({
  hidden:  {},
  visible: { transition: { staggerChildren: stagger, delayChildren } },
});

export const fadeUpItem: Variants = {
  hidden:  { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
};

export const fadeInItem: Variants = {
  hidden:  { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.3 } },
};

export const scaleInItem: Variants = {
  hidden:  { opacity: 0, scale: 0.98 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } },
};

export const hoverLift = { whileHover: { y: -2 } };
export const tapShrink = { whileTap: { scale: 0.98 } };
