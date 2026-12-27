import { useEffect, useRef, useState } from 'react';

/**
 * Smoothly animates a container's pixel height whenever its inner content grows or shrinks.
 * Enables CSS transitions on dynamic auto-height sections without an initial mount jump.
 */
export function useSmoothHeight<T extends HTMLElement = HTMLDivElement>() {
  const innerRef = useRef<T | null>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);
  const [animateReady, setAnimateReady] = useState(false);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.ceil(el.getBoundingClientRect().height);
      if (next > 0) setHeight(next);
    };

    measure();
    const raf = requestAnimationFrame(() => setAnimateReady(true));

    const observer = new ResizeObserver(measure);
    observer.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return { innerRef, height, animateReady };
}
