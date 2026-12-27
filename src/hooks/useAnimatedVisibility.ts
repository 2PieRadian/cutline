import { useEffect, useState } from 'react';

/**
 * Keeps an overlay, modal, popover, or toast mounted long enough to play its exit animation
 * before unmounting cleanly.
 */
export function useAnimatedVisibility(isOpen: boolean, exitMs = 170): {
  shouldRender: boolean;
  isClosing: boolean;
} {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      return;
    }

    if (shouldRender) {
      setIsClosing(true);
      const timer = window.setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, exitMs);
      return () => window.clearTimeout(timer);
    }
  }, [exitMs, isOpen, shouldRender]);

  return { shouldRender, isClosing };
}
