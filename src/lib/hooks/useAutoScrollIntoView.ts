import { useEffect, useRef } from 'react';

export interface AutoScrollOptions {
  /** Whether to focus the first interactive field after panning (default: true). */
  autoFocus?: boolean;
  /** Scroll alignment for scrollIntoView (default: 'start'). */
  block?: ScrollLogicalPosition;
  /** Optional changing key that triggers a re-pan even while `isOpen` stays true (e.g. editing a different item). */
  triggerKey?: string | number | null;
}

const FOCUSABLE_SELECTOR =
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]), textarea:not([disabled]), select:not([disabled])';

/**
 * Smoothly scrolls ("pans") an inline window, form, or editor pane into view
 * whenever it opens (or when `triggerKey` changes), and optionally focuses its
 * first text/select control without jumping the scroll position.
 *
 * Attach `scroll-mt-20` or `scroll-mt-24` to the target element so it clears
 * sticky headers cleanly.
 */
export function useAutoScrollIntoView<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  options: AutoScrollOptions = {},
) {
  const { autoFocus = true, block = 'start', triggerKey } = options;
  const ref = useRef<T | null>(null);
  const prevOpenRef = useRef(false);
  const prevKeyRef = useRef<string | number | null | undefined>(triggerKey);

  useEffect(() => {
    const justOpened = isOpen && !prevOpenRef.current;
    const keyChanged = isOpen && triggerKey !== undefined && triggerKey !== prevKeyRef.current;
    prevOpenRef.current = isOpen;
    prevKeyRef.current = triggerKey;

    if (!isOpen || (!justOpened && !keyChanged)) {
      return;
    }

    const frameId = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;

      el.scrollIntoView({ behavior: 'smooth', block });

      if (autoFocus) {
        const firstField = el.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
        if (firstField && typeof firstField.focus === 'function') {
          firstField.focus({ preventScroll: true });
        }
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [isOpen, autoFocus, block, triggerKey]);

  return ref;
}

/**
 * Resets a scrollable modal dialog card's `scrollTop` back to `0` when opened
 * (or when `triggerKey` changes) so long forms always start at the top.
 */
export function useResetModalScroll<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  triggerKey?: string | number | null,
) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const frameId = requestAnimationFrame(() => {
      if (ref.current) {
        ref.current.scrollTop = 0;
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [isOpen, triggerKey]);

  return ref;
}
