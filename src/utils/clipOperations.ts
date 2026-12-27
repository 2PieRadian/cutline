import { COLOR_CYCLE, MIN_CLIP_DURATION } from '../constants/studio';
import type { AudioClip, TimeRange } from '../types/audio';

export function makeClipId(): string {
  return `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function cloneClips(clips: AudioClip[]): AudioClip[] {
  return clips.map((c) => ({ ...c }));
}

export function getTimelineDuration(clips: AudioClip[]): number {
  return clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0);
}

export function sortClipsByStart(clips: AudioClip[]): AudioClip[] {
  return [...clips].sort((a, b) => a.startTime - b.startTime);
}

/**
 * Produces a lightweight signature of timeline properties that affect audio scheduling.
 * Ignores visual-only fields (name, color, lane) and live-ramped fields (gain, muted).
 */
export function getPlaybackStructureSignature(clips: AudioClip[]): string {
  return clips
    .map(
      (c) =>
        `${c.id}:${c.sourceId}:${c.startTime.toFixed(4)}:${c.sourceStart.toFixed(4)}:${c.duration.toFixed(4)}:${c.fadeIn.toFixed(3)}:${c.fadeOut.toFixed(3)}:${c.reversed ? 1 : 0}`
    )
    .join('|');
}

export function splitClipAtTime(
  clips: AudioClip[],
  playheadTime: number,
  preferredClipId: string | null
): { clips: AudioClip[]; createdClipId: string } | null {
  const candidate =
    clips.find(
      (c) =>
        c.id === preferredClipId &&
        playheadTime > c.startTime + MIN_CLIP_DURATION &&
        playheadTime < c.startTime + c.duration - MIN_CLIP_DURATION
    ) ??
    clips.find(
      (c) =>
        playheadTime > c.startTime + MIN_CLIP_DURATION &&
        playheadTime < c.startTime + c.duration - MIN_CLIP_DURATION
    );

  if (!candidate) return null;

  const leftDur = playheadTime - candidate.startTime;
  const rightDur = candidate.duration - leftDur;
  const baseName = candidate.name.replace(/\s+\(Part \d+\)$/, '');

  const leftClip: AudioClip = {
    ...candidate,
    name: `${baseName} (Part 1)`,
    duration: leftDur,
    fadeOut: 0,
    fadeIn: Math.min(candidate.fadeIn, leftDur / 2),
    sourceStart: candidate.reversed ? candidate.sourceStart + rightDur : candidate.sourceStart,
  };

  const nextColor = COLOR_CYCLE[(COLOR_CYCLE.indexOf(candidate.color) + 1) % COLOR_CYCLE.length];
  const rightClip: AudioClip = {
    ...candidate,
    id: makeClipId(),
    name: `${baseName} (Part 2)`,
    startTime: playheadTime,
    duration: rightDur,
    fadeIn: 0,
    fadeOut: Math.min(candidate.fadeOut, rightDur / 2),
    sourceStart: candidate.reversed ? candidate.sourceStart : candidate.sourceStart + leftDur,
    color: nextColor,
  };

  return {
    clips: clips.flatMap((c) => (c.id === candidate.id ? [leftClip, rightClip] : [c])),
    createdClipId: rightClip.id,
  };
}

export function duplicateClip(
  clips: AudioClip[],
  clipId: string
): { clips: AudioClip[]; copy: AudioClip } | null {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return null;

  const insertAt = target.startTime + target.duration;
  const copy: AudioClip = {
    ...target,
    id: makeClipId(),
    name: `${target.name} Copy`,
    startTime: insertAt,
  };

  const shifted = clips.map((c) =>
    c.startTime >= insertAt - 0.001 ? { ...c, startTime: c.startTime + copy.duration } : c
  );

  return { clips: [...shifted, copy], copy };
}

export function closeClipGaps(clips: AudioClip[]): AudioClip[] {
  let cursor = 0;
  return sortClipsByStart(clips).map((clip) => {
    const updated = { ...clip, startTime: cursor, lane: 0 };
    cursor += clip.duration;
    return updated;
  });
}

export function insertSilencePause(
  clips: AudioClip[],
  anchorTime: number,
  pauseSeconds = 1.0
): AudioClip[] {
  return clips.map((c) =>
    c.startTime >= anchorTime - 0.005 ? { ...c, startTime: c.startTime + pauseSeconds } : c
  );
}

export function reorderClipsInSequence(
  clips: AudioClip[],
  fromIdx: number,
  toIdx: number
): { clips: AudioClip[]; movedClip: AudioClip } | null {
  const ordered = sortClipsByStart(clips);
  if (
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= ordered.length ||
    toIdx >= ordered.length ||
    fromIdx === toIdx
  ) {
    return null;
  }

  const [moved] = ordered.splice(fromIdx, 1);
  ordered.splice(toIdx, 0, moved);

  let cursor = 0;
  const resequenced = ordered.map((clip) => {
    const updated = { ...clip, startTime: cursor, lane: 0 };
    cursor += clip.duration;
    return updated;
  });

  return { clips: resequenced, movedClip: resequenced[toIdx] };
}

export function keepRangeOnClips(clips: AudioClip[], range: TimeRange): AudioClip[] {
  const { start, end } = range;
  if (end - start <= MIN_CLIP_DURATION) return [];

  const kept: AudioClip[] = [];
  for (const clip of clips) {
    const clipEnd = clip.startTime + clip.duration;
    const ovStart = Math.max(start, clip.startTime);
    const ovEnd = Math.min(end, clipEnd);
    if (ovEnd - ovStart < MIN_CLIP_DURATION) continue;

    const trimLeft = ovStart - clip.startTime;
    const newDur = ovEnd - ovStart;
    const trimRight = clipEnd - ovEnd;

    kept.push({
      ...clip,
      startTime: ovStart - start,
      duration: newDur,
      sourceStart: clip.reversed ? clip.sourceStart + trimRight : clip.sourceStart + trimLeft,
      fadeIn: Math.min(clip.fadeIn, newDur / 2),
      fadeOut: Math.min(clip.fadeOut, newDur / 2),
    });
  }
  return kept;
}

export function deleteRangeOnClips(clips: AudioClip[], range: TimeRange): AudioClip[] {
  const { start, end } = range;
  const cutDur = end - start;
  if (cutDur <= MIN_CLIP_DURATION) return clips;

  const result: AudioClip[] = [];
  for (const clip of clips) {
    const clipEnd = clip.startTime + clip.duration;

    if (clipEnd <= start) {
      result.push(clip);
      continue;
    }

    if (clip.startTime >= end) {
      result.push({ ...clip, startTime: Math.max(0, clip.startTime - cutDur) });
      continue;
    }

    if (clip.startTime < start) {
      const leftDur = start - clip.startTime;
      if (leftDur >= MIN_CLIP_DURATION) {
        result.push({
          ...clip,
          duration: leftDur,
          sourceStart: clip.reversed ? clip.sourceStart + (clipEnd - start) : clip.sourceStart,
          fadeIn: Math.min(clip.fadeIn, leftDur / 2),
          fadeOut: 0,
        });
      }
    }

    if (clipEnd > end) {
      const rightDur = clipEnd - end;
      if (rightDur >= MIN_CLIP_DURATION) {
        result.push({
          ...clip,
          id: makeClipId(),
          startTime: start,
          duration: rightDur,
          sourceStart: clip.reversed ? clip.sourceStart : clip.sourceStart + (end - clip.startTime),
          fadeIn: 0,
          fadeOut: Math.min(clip.fadeOut, rightDur / 2),
        });
      }
    }
  }
  return result;
}

export function extractRangeAsPart(
  clips: AudioClip[],
  range: TimeRange
): { clips: AudioClip[]; extractedId: string | null } {
  const { start, end } = range;
  if (end - start <= MIN_CLIP_DURATION) return { clips, extractedId: null };

  const result: AudioClip[] = [];
  let extractedId: string | null = null;

  for (const clip of clips) {
    const clipEnd = clip.startTime + clip.duration;
    if (clipEnd <= start || clip.startTime >= end) {
      result.push(clip);
      continue;
    }

    if (clip.startTime < start) {
      const leftDur = start - clip.startTime;
      if (leftDur >= MIN_CLIP_DURATION) {
        result.push({
          ...clip,
          duration: leftDur,
          sourceStart: clip.reversed ? clip.sourceStart + (clipEnd - start) : clip.sourceStart,
          fadeOut: 0,
        });
      }
    }

    const midStart = Math.max(start, clip.startTime);
    const midEnd = Math.min(end, clipEnd);
    const midDur = midEnd - midStart;
    if (midDur >= MIN_CLIP_DURATION) {
      const newId = makeClipId();
      if (!extractedId) extractedId = newId;
      const trimLeft = midStart - clip.startTime;
      const trimRight = clipEnd - midEnd;
      const nextColor = COLOR_CYCLE[(COLOR_CYCLE.indexOf(clip.color) + 1) % COLOR_CYCLE.length];
      result.push({
        ...clip,
        id: newId,
        name: `${clip.name} Clip`,
        startTime: midStart,
        duration: midDur,
        sourceStart: clip.reversed ? clip.sourceStart + trimRight : clip.sourceStart + trimLeft,
        fadeIn: 0,
        fadeOut: 0,
        color: nextColor,
      });
    }

    if (clipEnd > end) {
      const rightDur = clipEnd - end;
      if (rightDur >= MIN_CLIP_DURATION) {
        result.push({
          ...clip,
          id: makeClipId(),
          startTime: end,
          duration: rightDur,
          sourceStart: clip.reversed ? clip.sourceStart : clip.sourceStart + (end - clip.startTime),
          fadeIn: 0,
        });
      }
    }
  }

  return { clips: result, extractedId };
}
