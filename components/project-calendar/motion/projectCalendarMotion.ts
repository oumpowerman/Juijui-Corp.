import type { Transition, Variants } from 'framer-motion';

export type CalendarNavDirection = -1 | 0 | 1;

/**
 * Shared snappy, well-damped spring physics for Project Calendar UI controls
 * (layoutId pills, edit-pin badges, checkboxes, micro-taps).
 * Settling time stays crisp (~170ms) so rapid clicks never feel sluggish.
 */
export const PROJECT_CAL_SPRING: Transition = {
    type: 'spring',
    stiffness: 420,
    damping: 32,
    mass: 0.7,
};

/**
 * Smooth height collapse spring for secondary strips & alert banners.
 */
export const PROJECT_CAL_COLLAPSE_SPRING: Transition = {
    height: { type: 'spring', stiffness: 340, damping: 32, mass: 0.75 },
    opacity: { duration: 0.16, ease: [0.16, 1, 0.3, 1] as const },
};

/**
 * Crisp deceleration curve (<= 180ms) for directional slides, view switches, and popovers.
 */
export const PROJECT_CAL_EASE = [0.16, 1, 0.3, 1] as const;

export const PROJECT_CAL_FAST_TRANSITION: Transition = {
    duration: 0.16,
    ease: PROJECT_CAL_EASE,
};

export const PROJECT_CAL_POPOVER_TRANSITION: Transition = {
    duration: 0.15,
    ease: PROJECT_CAL_EASE,
};

/**
 * Directional title transition inside the locked-width header slot:
 * - dir = -1 (Prev): slides in from left (-14px)
 * - dir = +1 (Next): slides in from right (+14px)
 * - dir =  0 (Mode switch / Today): subtle vertical slide (+8px -> 0 -> -8px)
 */
export const periodTitleVariants: Variants = {
    enter: (dir: CalendarNavDirection) => ({
        opacity: 0,
        x: dir === 0 ? 0 : dir > 0 ? 14 : -14,
        y: dir === 0 ? 8 : 0,
    }),
    center: {
        opacity: 1,
        x: 0,
        y: 0,
        transition: {
            duration: 0.17,
            ease: PROJECT_CAL_EASE,
        },
    },
    exit: (dir: CalendarNavDirection) => ({
        opacity: 0,
        x: dir === 0 ? 0 : dir > 0 ? -14 : 14,
        y: dir === 0 ? -8 : 0,
        transition: {
            duration: 0.12,
            ease: PROJECT_CAL_EASE,
        },
    }),
};

/**
 * Directional viewport transition for calendar period changes (< / > / Today).
 * Short slide distance (20px) keeps large grids crisp and responsive at 60fps.
 */
export const periodViewportVariants: Variants = {
    enter: (dir: CalendarNavDirection) => ({
        opacity: 0,
        x: dir === 0 ? 0 : dir > 0 ? 20 : -20,
        y: dir === 0 ? 6 : 0,
    }),
    center: {
        opacity: 1,
        x: 0,
        y: 0,
        transition: {
            duration: 0.18,
            ease: PROJECT_CAL_EASE,
        },
    },
    exit: (dir: CalendarNavDirection) => ({
        opacity: 0,
        x: dir === 0 ? 0 : dir > 0 ? -16 : 16,
        y: dir === 0 ? -4 : 0,
        transition: {
            duration: 0.12,
            ease: PROJECT_CAL_EASE,
        },
    }),
};

/**
 * Top-level view mode crossfade (MONTH <-> WEEK <-> LANES).
 */
export const viewModeVariants: Variants = {
    initial: {
        opacity: 0,
        y: 6,
    },
    animate: {
        opacity: 1,
        y: 0,
        transition: {
            duration: 0.17,
            ease: PROJECT_CAL_EASE,
        },
    },
    exit: {
        opacity: 0,
        y: -4,
        transition: {
            duration: 0.11,
            ease: PROJECT_CAL_EASE,
        },
    },
};

/**
 * Tab content directional slide inside the Unified Filter Popover.
 */
export const filterTabPanelVariants: Variants = {
    enter: (dir: number) => ({
        opacity: 0,
        x: dir > 0 ? 12 : dir < 0 ? -12 : 0,
    }),
    center: {
        opacity: 1,
        x: 0,
        transition: {
            duration: 0.15,
            ease: PROJECT_CAL_EASE,
        },
    },
    exit: (dir: number) => ({
        opacity: 0,
        x: dir > 0 ? -12 : dir < 0 ? 12 : 0,
        transition: {
            duration: 0.1,
            ease: PROJECT_CAL_EASE,
        },
    }),
};

/**
 * Tactile press micro-interaction for compact buttons & chips.
 */
export const TACTILE_TAP = { scale: 0.96 } as const;
export const TACTILE_ICON_TAP = { scale: 0.92 } as const;
