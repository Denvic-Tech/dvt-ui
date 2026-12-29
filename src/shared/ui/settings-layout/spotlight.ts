import { tokens } from '@/shared/ui/clean-minimal/tokens';

const DURATION_MS = 3000;

/** Soft area behind a setting. Invisible until playSpotlight runs. */
export const spotlight = (inset = '4px -10px') =>
  ({
    position: 'relative',
    isolation: 'isolate',
    '&::before': {
      content: '""',
      position: 'absolute',
      zIndex: -1,
      inset,
      borderRadius: '10px',
      backgroundColor: tokens.accentSoft,
      opacity: 0,
      pointerEvents: 'none',
    },
  }) as const;

let current: Animation | undefined;

/** Shows where the setting is for a few seconds, then fades away. */
export const playSpotlight = (element: HTMLElement) => {
  // Only one setting is highlighted at a time.
  current?.cancel();
  current = element.animate?.(
    [
      { opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { opacity: 1, offset: 0.65 },
      { opacity: 0 },
    ],
    { duration: DURATION_MS, easing: 'ease-out', pseudoElement: '::before' }
  );
};
