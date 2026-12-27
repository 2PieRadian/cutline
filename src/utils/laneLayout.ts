import type { AudioClip } from '../types/audio';

const OVERLAP_EPSILON_SEC = 0.004;

export interface LaneBounds {
  top: number;
  height: number;
  clipTop: number;
  clipHeight: number;
}

export interface LaneGeometry {
  laneCount: number;
  laneHeight: number;
  totalTrackHeight: number;
  getLaneBounds: (laneIndex: number) => LaneBounds;
}

export function clipsOverlapInTime(a: AudioClip, b: AudioClip): boolean {
  const aEnd = a.startTime + a.duration;
  const bEnd = b.startTime + b.duration;
  return a.startTime < bEnd - OVERLAP_EPSILON_SEC && b.startTime < aEnd - OVERLAP_EPSILON_SEC;
}

/**
 * Assigns every clip to a visual track lane so overlapping clips NEVER collide in the UI.
 * - Stationary clips keep their existing lane (preferring lowest non-overlapping lane from their `lane` value).
 * - If a dragged/active clip overlaps another clip on its target lane, it automatically drops into
 *   the first free lane below while stationary clips stay rock-steady in place.
 */
export function computeClipLanes(
  clips: AudioClip[],
  activeClipId?: string | null
): { laneById: Map<string, number>; laneCount: number } {
  const laneById = new Map<string, number>();
  const lanes: AudioClip[][] = [];

  const placeClip = (clip: AudioClip, minLane: number) => {
    let targetLane = Math.max(0, minLane);
    while (true) {
      const occupants = lanes[targetLane] ?? [];
      const collides = occupants.some((other) => clipsOverlapInTime(clip, other));
      if (!collides) {
        if (!lanes[targetLane]) lanes[targetLane] = [];
        lanes[targetLane].push(clip);
        laneById.set(clip.id, targetLane);
        return;
      }
      targetLane++;
    }
  };

  // Place stationary clips first so they never jump while another clip is being dragged over them
  const stationary = clips
    .filter((c) => c.id !== activeClipId)
    .sort((a, b) => {
      const laneDiff = (a.lane ?? 0) - (b.lane ?? 0);
      if (laneDiff !== 0) return laneDiff;
      return a.startTime - b.startTime;
    });

  for (const clip of stationary) {
    placeClip(clip, clip.lane ?? 0);
  }

  // Place the actively dragged clip last so it drops cleanly below any overlapping clip
  if (activeClipId) {
    const active = clips.find((c) => c.id === activeClipId);
    if (active) {
      placeClip(active, active.lane ?? 0);
    }
  }

  let maxLane = 0;
  for (const lane of laneById.values()) {
    if (lane > maxLane) maxLane = lane;
  }

  return {
    laneById,
    laneCount: Math.max(1, maxLane + 1),
  };
}

/**
 * Computes consistent vertical pixel geometry shared by Canvas waveforms, ClipBlock overlays,
 * and track lane dividers.
 */
export function getLaneGeometry(laneCount: number, viewportTrackHeight: number): LaneGeometry {
  const safeCount = Math.max(1, laneCount);
  const safeViewport = Math.max(160, viewportTrackHeight);

  // Single track enjoys a spacious full-stage height; multi-track stacks crisp 128px lanes
  const laneHeight =
    safeCount === 1
      ? Math.max(160, safeViewport)
      : Math.max(124, Math.floor(Math.min(156, safeViewport / safeCount)));

  const totalTrackHeight = Math.max(safeViewport, safeCount * laneHeight);
  const topPad = safeCount === 1 ? 20 : 24;
  const bottomPad = safeCount === 1 ? 20 : 10;

  return {
    laneCount: safeCount,
    laneHeight,
    totalTrackHeight,
    getLaneBounds: (laneIndex: number): LaneBounds => {
      const top = laneIndex * laneHeight;
      return {
        top,
        height: laneHeight,
        clipTop: top + topPad,
        clipHeight: Math.max(52, laneHeight - topPad - bottomPad),
      };
    },
  };
}
