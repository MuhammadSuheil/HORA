import type { Transition } from 'framer-motion';

/** One spring for everything that moves, so the app settles the same way everywhere (fast, no wobble). */
export const spring: Transition = { type: 'spring', stiffness: 520, damping: 40, mass: .9 };
/** Softer spring for larger surfaces such as Shelter cards. */
export const cardSpring: Transition = { type: 'spring', stiffness: 380, damping: 34, mass: 1 };
/** Removal: shrink and fade quickly, then the item is removed and neighbours spring into the gap. */
export const exitTo = { opacity: 0, scale: .9 } as const;
export const EXIT_MS = 200;
export const exitTransition = { duration: EXIT_MS / 1000, ease: [.32, .72, 0, 1] } as const;
export const enterFrom = { opacity: 0, scale: .94 } as const;
export const enterTo = { opacity: 1, scale: 1 } as const;
