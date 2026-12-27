import { useCallback, useEffect, useRef } from 'react';
import type React from 'react';
import { clamp } from '../utils/formatters';

interface UseTimelineAutoScrollParams {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  isDragActive: () => boolean;
  onScrollUpdate: (nextScrollLeft: number) => void;
  onPointerTick: (clientX: number, clientY: number) => void;
}

const EDGE_ZONE_PX = 68;
const MIN_SPEED_PX_PER_SEC = 260;
const MAX_SPEED_PX_PER_SEC = 1500;

/**
 * Automatically pans the horizontal timeline viewport whenever the user drags
 * the seekbar, range handles, or clips near or beyond the left/right edges.
 */
export function useTimelineAutoScroll({
  scrollRef,
  isDragActive,
  onScrollUpdate,
  onPointerTick,
}: UseTimelineAutoScrollParams) {
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const isDragActiveRef = useRef(isDragActive);
  isDragActiveRef.current = isDragActive;

  const onScrollUpdateRef = useRef(onScrollUpdate);
  onScrollUpdateRef.current = onScrollUpdate;

  const onPointerTickRef = useRef(onPointerTick);
  onPointerTickRef.current = onPointerTick;

  const stopAutoScroll = useCallback(() => {
    pointerRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastFrameTimeRef.current = 0;
  }, []);

  const tick = useCallback(
    (now: number) => {
      if (!isDragActiveRef.current() || !pointerRef.current) {
        stopAutoScroll();
        return;
      }

      const el = scrollRef.current;
      if (!el) {
        stopAutoScroll();
        return;
      }

      const dt = lastFrameTimeRef.current > 0 ? Math.min(0.05, (now - lastFrameTimeRef.current) / 1000) : 0.016;
      lastFrameTimeRef.current = now;

      const rect = el.getBoundingClientRect();
      const { x, y } = pointerRef.current;

      let direction = 0;
      let intensity = 0;

      if (x > rect.right - EDGE_ZONE_PX) {
        direction = 1;
        intensity = clamp((x - (rect.right - EDGE_ZONE_PX)) / EDGE_ZONE_PX, 0.05, 2.5);
      } else if (x < rect.left + EDGE_ZONE_PX) {
        direction = -1;
        intensity = clamp(((rect.left + EDGE_ZONE_PX) - x) / EDGE_ZONE_PX, 0.05, 2.5);
      }

      if (direction !== 0) {
        const speed =
          MIN_SPEED_PX_PER_SEC +
          (MAX_SPEED_PX_PER_SEC - MIN_SPEED_PX_PER_SEC) * Math.min(1, intensity / 1.8);
        const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
        const nextScroll = clamp(el.scrollLeft + direction * speed * dt, 0, maxScroll);

        if (Math.abs(nextScroll - el.scrollLeft) > 0.25) {
          el.scrollLeft = nextScroll;
          onScrollUpdateRef.current(nextScroll);
          onPointerTickRef.current(x, y);
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    },
    [scrollRef, stopAutoScroll]
  );

  const updatePointer = useCallback(
    (clientX: number, clientY: number) => {
      pointerRef.current = { x: clientX, y: clientY };
      if (rafRef.current === null && isDragActiveRef.current()) {
        lastFrameTimeRef.current = performance.now();
        rafRef.current = requestAnimationFrame(tick);
      }
    },
    [tick]
  );

  useEffect(() => stopAutoScroll, [stopAutoScroll]);

  return { updatePointer, stopAutoScroll };
}
