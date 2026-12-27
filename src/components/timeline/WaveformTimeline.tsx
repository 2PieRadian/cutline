import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MIN_CLIP_DURATION, TIMELINE_LEFT_PADDING_PX } from '../../constants/studio';
import { useTimelineAutoScroll } from '../../hooks/useTimelineAutoScroll';
import type { AudioClip, SourceAudioFile, TimeRange, ToolMode } from '../../types/audio';
import { clamp } from '../../utils/formatters';
import { computeClipLanes, getLaneGeometry } from '../../utils/laneLayout';
import { drawTimeRuler, drawWaveforms, pixelToTime, timeToPixel } from './canvasRenderer';
import { ClipBlock } from './ClipBlock';
import { SelectionBar } from './SelectionBar';
import { SelectionOverlay } from './SelectionOverlay';

interface WaveformTimelineProps {
  clips: AudioClip[];
  sources: Record<string, SourceAudioFile>;
  selectedClipId: string | null;
  playheadTime: number;
  isPlaying: boolean;
  selectionRange: TimeRange | null;
  toolMode: ToolMode;
  pixelsPerSecond: number;
  snapEnabled: boolean;
  totalDuration: number;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (time: number) => void;
  onUpdateClip: (clipId: string, updater: (clip: AudioClip) => AudioClip, commitHistory?: boolean) => void;
  onClipVolumeChange: (clipId: string, gain: number, commitHistory: boolean) => void;
  onClipMuteToggle: (clipId: string) => void;
  onCommitClipSnapshot: () => void;
  onSelectionChange: (range: TimeRange | null) => void;
  onKeepSelection: () => void;
  onDeleteSelection: () => void;
  onExtractSelection: () => void;
  onLoopSelection: () => void;
  onWheelZoom: (deltaY: number) => void;
}

type DragAction =
  | {
    type: 'move';
    clipId: string;
    startClientX: number;
    startClientY: number;
    startScrollLeft: number;
    initialStartTime: number;
    initialLane: number;
    clipDuration: number;
  }
  | {
    type: 'trim-left';
    clipId: string;
    startClientX: number;
    startScrollLeft: number;
    initialStartTime: number;
    initialSourceStart: number;
    initialDuration: number;
  }
  | {
    type: 'trim-right';
    clipId: string;
    startClientX: number;
    startScrollLeft: number;
    initialSourceStart: number;
    initialDuration: number;
    sourceDuration: number;
  }
  | { type: 'fade-in'; clipId: string; startClientX: number; startScrollLeft: number; initialFadeIn: number; clipDuration: number }
  | { type: 'fade-out'; clipId: string; startClientX: number; startScrollLeft: number; initialFadeOut: number; clipDuration: number }
  | { type: 'range'; anchorTime: number }
  | { type: 'range-edge'; fixedTime: number }
  | { type: 'scrub' };

export const WaveformTimeline: React.FC<WaveformTimelineProps> = ({
  clips,
  sources,
  selectedClipId,
  playheadTime,
  isPlaying,
  selectionRange,
  toolMode,
  pixelsPerSecond,
  snapEnabled,
  totalDuration,
  onSelectClip,
  onSeek,
  onUpdateClip,
  onClipVolumeChange,
  onClipMuteToggle,
  onCommitClipSnapshot,
  onSelectionChange,
  onKeepSelection,
  onDeleteSelection,
  onExtractSelection,
  onLoopSelection,
  onWheelZoom,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<DragAction | null>(null);

  const [viewportWidth, setViewportWidth] = useState(960);
  const [viewportHeight, setViewportHeight] = useState(312);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [snapGuideTime, setSnapGuideTime] = useState<number | null>(null);
  const [activeDragClipId, setActiveDragClipId] = useState<string | null>(null);
  const [isDraggingRangeEdge, setIsDraggingRangeEdge] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [openVolumeClipId, setOpenVolumeClipId] = useState<string | null>(null);

  useEffect(() => {
    if (!openVolumeClipId) return;
    const closePopover = () => setOpenVolumeClipId(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopover();
    };
    window.addEventListener('mousedown', closePopover);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', closePopover);
      window.removeEventListener('keydown', onKey);
    };
  }, [openVolumeClipId]);

  // Resolve multi-track lanes so overlapping parts always stack vertically below each other
  const { laneById, laneCount } = useMemo(
    () => computeClipLanes(clips, activeDragClipId),
    [clips, activeDragClipId]
  );

  const laneByIdRef = useRef(laneById);
  laneByIdRef.current = laneById;

  const viewportTrackHeight = Math.max(160, viewportHeight - 32);
  const laneGeometry = useMemo(
    () => getLaneGeometry(laneCount, viewportTrackHeight),
    [laneCount, viewportTrackHeight]
  );

  const laneHeightRef = useRef(laneGeometry.laneHeight);
  laneHeightRef.current = laneGeometry.laneHeight;

  const timelineDuration = Math.max(totalDuration + 4, 12);
  const contentWidth = Math.max(
    viewportWidth,
    Math.ceil(TIMELINE_LEFT_PADDING_PX * 2 + timelineDuration * pixelsPerSecond)
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateSize = () => {
      setViewportWidth(el.clientWidth);
      setViewportHeight(el.clientHeight);
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (rulerCanvasRef.current) {
      drawTimeRuler(rulerCanvasRef.current, viewportWidth, scrollLeft, pixelsPerSecond);
    }
  }, [pixelsPerSecond, scrollLeft, viewportWidth]);

  useEffect(() => {
    if (waveCanvasRef.current) {
      drawWaveforms(
        waveCanvasRef.current,
        clips,
        sources,
        laneById,
        laneGeometry,
        viewportWidth,
        scrollLeft,
        pixelsPerSecond
      );
    }
  }, [clips, laneById, laneGeometry, pixelsPerSecond, scrollLeft, sources, viewportWidth]);

  const applySnap = useCallback(
    (candidateTime: number, excludeClipId: string, clipDuration: number) => {
      if (!snapEnabled) return { time: Math.max(0, candidateTime), snappedTo: null };
      const thresholdSec = 10 / pixelsPerSecond;
      let bestDist = thresholdSec;
      let bestTime = candidateTime;
      let snappedTo: number | null = null;

      const targets: number[] = [0, playheadTime];
      for (const c of clips) {
        if (c.id !== excludeClipId) targets.push(c.startTime, c.startTime + c.duration);
      }

      for (const target of targets) {
        const distStart = Math.abs(candidateTime - target);
        if (distStart < bestDist) {
          bestDist = distStart;
          bestTime = target;
          snappedTo = target;
        }
        const distEnd = Math.abs(candidateTime + clipDuration - target);
        if (distEnd < bestDist) {
          bestDist = distEnd;
          bestTime = Math.max(0, target - clipDuration);
          snappedTo = target;
        }
      }

      return { time: Math.max(0, bestTime), snappedTo };
    },
    [clips, pixelsPerSecond, playheadTime, snapEnabled]
  );

  const clientXToTime = useCallback(
    (clientX: number) => {
      const el = scrollRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      return pixelToTime(clientX - rect.left + el.scrollLeft, pixelsPerSecond);
    },
    [pixelsPerSecond]
  );

  // Auto-follow playhead smoothly during active playback when zoomed in
  useEffect(() => {
    if (!isPlaying || isScrubbing) return;
    const el = scrollRef.current;
    if (!el) return;
    const playheadPx = timeToPixel(playheadTime, pixelsPerSecond);
    const rightBound = el.scrollLeft + el.clientWidth - 56;
    const leftBound = el.scrollLeft + 24;

    if (playheadPx > rightBound) {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const next = Math.min(maxScroll, playheadPx - el.clientWidth * 0.25);
      el.scrollLeft = next;
      setScrollLeft(next);
    } else if (playheadPx < leftBound && el.scrollLeft > 0) {
      const next = Math.max(0, playheadPx - 40);
      el.scrollLeft = next;
      setScrollLeft(next);
    }
  }, [isPlaying, isScrubbing, pixelsPerSecond, playheadTime]);

  const applyDragPointer = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.type === 'scrub') {
        setIsScrubbing(true);
        onSeek(clientXToTime(clientX));
        return;
      }

      if (drag.type === 'range') {
        const currentT = clientXToTime(clientX);
        const start = Math.min(drag.anchorTime, currentT);
        const end = Math.max(drag.anchorTime, currentT);
        onSelectionChange(end - start > 0.02 ? { start, end } : null);
        return;
      }

      if (drag.type === 'range-edge') {
        const rawT = clientXToTime(clientX);
        const { time: snappedT, snappedTo } = applySnap(rawT, '', 0);
        setSnapGuideTime(snappedTo);
        const start = Math.min(drag.fixedTime, snappedT);
        const end = Math.max(drag.fixedTime, snappedT);
        if (end - start >= 0.02) {
          onSelectionChange({ start, end });
        } else {
          onSelectionChange({ start: drag.fixedTime, end: drag.fixedTime + 0.02 });
        }
        return;
      }

      const currentScroll = scrollRef.current?.scrollLeft ?? 0;
      const deltaPx = clientX - drag.startClientX + (currentScroll - drag.startScrollLeft);
      const deltaSec = deltaPx / pixelsPerSecond;

      if (drag.type === 'move') {
        const rawStart = Math.max(0, drag.initialStartTime + deltaSec);
        const { time, snappedTo } = applySnap(rawStart, drag.clipId, drag.clipDuration);
        const laneStep = Math.max(76, laneHeightRef.current * 0.72);
        const laneDelta = Math.round((clientY - drag.startClientY) / laneStep);
        const desiredLane = Math.max(0, drag.initialLane + laneDelta);

        setSnapGuideTime(snappedTo);
        onUpdateClip(drag.clipId, (c) => ({ ...c, startTime: time, lane: desiredLane }), false);
      } else if (drag.type === 'trim-left') {
        const clampedDelta = clamp(
          deltaSec,
          -drag.initialSourceStart,
          drag.initialDuration - MIN_CLIP_DURATION
        );
        const rawStart = Math.max(0, drag.initialStartTime + clampedDelta);
        const actualDelta = rawStart - drag.initialStartTime;
        const nextDur = Math.max(MIN_CLIP_DURATION, drag.initialDuration - actualDelta);
        const nextSourceStart = Math.max(0, drag.initialSourceStart + actualDelta);
        onUpdateClip(
          drag.clipId,
          (c) => ({
            ...c,
            startTime: rawStart,
            sourceStart: nextSourceStart,
            duration: nextDur,
            fadeIn: Math.min(c.fadeIn, nextDur / 2),
            fadeOut: Math.min(c.fadeOut, nextDur / 2),
          }),
          false
        );
      } else if (drag.type === 'trim-right') {
        const maxDur = drag.sourceDuration - drag.initialSourceStart;
        const nextDur = clamp(drag.initialDuration + deltaSec, MIN_CLIP_DURATION, maxDur);
        onUpdateClip(
          drag.clipId,
          (c) => ({
            ...c,
            duration: nextDur,
            fadeIn: Math.min(c.fadeIn, nextDur / 2),
            fadeOut: Math.min(c.fadeOut, nextDur / 2),
          }),
          false
        );
      } else if (drag.type === 'fade-in') {
        const nextFade = clamp(drag.initialFadeIn + deltaSec, 0, drag.clipDuration / 2);
        onUpdateClip(drag.clipId, (c) => ({ ...c, fadeIn: nextFade }), false);
      } else if (drag.type === 'fade-out') {
        const nextFade = clamp(drag.initialFadeOut - deltaSec, 0, drag.clipDuration / 2);
        onUpdateClip(drag.clipId, (c) => ({ ...c, fadeOut: nextFade }), false);
      }
    },
    [applySnap, clientXToTime, onSeek, onSelectionChange, onUpdateClip, pixelsPerSecond]
  );

  const { updatePointer: updateAutoScrollPointer, stopAutoScroll } = useTimelineAutoScroll({
    scrollRef,
    isDragActive: () => dragRef.current !== null,
    onScrollUpdate: setScrollLeft,
    onPointerTick: applyDragPointer,
  });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      applyDragPointer(e.clientX, e.clientY);
      updateAutoScrollPointer(e.clientX, e.clientY);
    };

    const handleMouseUp = () => {
      const drag = dragRef.current;
      if (!drag) return;

      stopAutoScroll();

      // Persist resolved anti-overlap lane so clip remains calmly where it landed
      if (drag.type === 'move' || drag.type === 'trim-left' || drag.type === 'trim-right') {
        const resolvedLane = laneByIdRef.current.get(drag.clipId);
        if (typeof resolvedLane === 'number') {
          onUpdateClip(drag.clipId, (c) => ({ ...c, lane: resolvedLane }), false);
        }
      }

      const shouldCommit =
        drag.type !== 'scrub' && drag.type !== 'range' && drag.type !== 'range-edge';
      dragRef.current = null;
      setActiveDragClipId(null);
      setIsDraggingRangeEdge(false);
      setIsScrubbing(false);
      setSnapGuideTime(null);
      if (shouldCommit) onCommitClipSnapshot();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [
    applyDragPointer,
    onCommitClipSnapshot,
    onUpdateClip,
    stopAutoScroll,
    updateAutoScrollPointer,
  ]);

  const handleRulerMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    onSeek(clientXToTime(e.clientX));
    dragRef.current = { type: 'scrub' };
    updateAutoScrollPointer(e.clientX, e.clientY);
  };

  const handleTrackMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const t = clientXToTime(e.clientX);
    if (toolMode === 'range' || e.shiftKey) {
      onSeek(t);
      onSelectionChange(null);
      dragRef.current = { type: 'range', anchorTime: t };
      updateAutoScrollPointer(e.clientX, e.clientY);
      return;
    }
    onSelectClip(null);
    onSelectionChange(null);
    onSeek(t);
    dragRef.current = { type: 'scrub' };
    updateAutoScrollPointer(e.clientX, e.clientY);
  };

  const handleClipBodyMouseDown = (e: React.MouseEvent, clip: AudioClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const t = clientXToTime(e.clientX);

    if (toolMode === 'range' || e.shiftKey) {
      onSeek(t);
      onSelectionChange(null);
      dragRef.current = { type: 'range', anchorTime: t };
      updateAutoScrollPointer(e.clientX, e.clientY);
      return;
    }

    const currentLane = laneById.get(clip.id) ?? clip.lane ?? 0;
    onSelectClip(clip.id);
    onSeek(t);
    setActiveDragClipId(clip.id);
    dragRef.current = {
      type: 'move',
      clipId: clip.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
      initialStartTime: clip.startTime,
      initialLane: currentLane,
      clipDuration: clip.duration,
    };
    updateAutoScrollPointer(e.clientX, e.clientY);
  };

  return (
    <section className="timeline-stage" aria-label="Audio waveform timeline">
      <div
        ref={scrollRef}
        className="timeline-scroll"
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey || e.altKey) {
            e.preventDefault();
            onWheelZoom(e.deltaY);
          }
        }}
      >
        <div
          className="timeline-inner"
          style={{
            width: `${contentWidth}px`,
            minHeight: `${laneGeometry.totalTrackHeight + 32}px`,
          }}
        >
          <div className="timeline-ruler" onMouseDown={handleRulerMouseDown}>
            <canvas
              ref={rulerCanvasRef}
              className="ruler-canvas"
              style={{ transform: `translate3d(${scrollLeft}px, 0, 0)` }}
            />
          </div>

          <div
            className={`timeline-track-area ${toolMode === 'range' ? 'mode-range' : ''}`}
            style={{ height: `${laneGeometry.totalTrackHeight}px` }}
            onMouseDown={handleTrackMouseDown}
          >
            <canvas
              ref={waveCanvasRef}
              className="waveform-canvas"
              style={{ transform: `translate3d(${scrollLeft}px, 0, 0)` }}
            />

            {/* Track lane labels when multiple tracks are active */}
            {laneCount > 1 &&
              Array.from({ length: laneCount }, (_, laneIdx) => {
                const bounds = laneGeometry.getLaneBounds(laneIdx);
                return (
                  <div
                    key={laneIdx}
                    className="track-lane-badge"
                    style={{
                      top: `${bounds.top + 6}px`,
                      transform: `translate3d(${scrollLeft}px, 0, 0)`,
                    }}
                  >
                    Track {laneIdx + 1}
                  </div>
                );
              })}

            {clips.map((clip) => {
              const src = sources[clip.sourceId];
              if (!src) return null;
              const laneIdx = laneById.get(clip.id) ?? 0;
              const bounds = laneGeometry.getLaneBounds(laneIdx);

              return (
                <ClipBlock
                  key={clip.id}
                  clip={clip}
                  leftPx={timeToPixel(clip.startTime, pixelsPerSecond)}
                  widthPx={Math.max(8, clip.duration * pixelsPerSecond)}
                  topPx={bounds.clipTop}
                  heightPx={bounds.clipHeight}
                  pixelsPerSecond={pixelsPerSecond}
                  isSelected={clip.id === selectedClipId}
                  isVolumeOpen={clip.id === openVolumeClipId}
                  onToggleVolumePopover={() => {
                    onSelectClip(clip.id);
                    setOpenVolumeClipId((prev) => (prev === clip.id ? null : clip.id));
                  }}
                  onChangeGain={(gain, commit) => onClipVolumeChange(clip.id, gain, commit)}
                  onToggleMute={() => onClipMuteToggle(clip.id)}
                  onCommitVolume={onCommitClipSnapshot}
                  onBodyMouseDown={(e) => handleClipBodyMouseDown(e, clip)}
                  onTrimLeftMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    setActiveDragClipId(clip.id);
                    dragRef.current = {
                      type: 'trim-left',
                      clipId: clip.id,
                      startClientX: e.clientX,
                      startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
                      initialStartTime: clip.startTime,
                      initialSourceStart: clip.sourceStart,
                      initialDuration: clip.duration,
                    };
                    updateAutoScrollPointer(e.clientX, e.clientY);
                  }}
                  onTrimRightMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    setActiveDragClipId(clip.id);
                    dragRef.current = {
                      type: 'trim-right',
                      clipId: clip.id,
                      startClientX: e.clientX,
                      startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
                      initialSourceStart: clip.sourceStart,
                      initialDuration: clip.duration,
                      sourceDuration: src.duration,
                    };
                    updateAutoScrollPointer(e.clientX, e.clientY);
                  }}
                  onFadeInMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    dragRef.current = {
                      type: 'fade-in',
                      clipId: clip.id,
                      startClientX: e.clientX,
                      startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
                      initialFadeIn: clip.fadeIn,
                      clipDuration: clip.duration,
                    };
                  }}
                  onFadeOutMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    dragRef.current = {
                      type: 'fade-out',
                      clipId: clip.id,
                      startClientX: e.clientX,
                      startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
                      initialFadeOut: clip.fadeOut,
                      clipDuration: clip.duration,
                    };
                  }}
                />
              );
            })}

            <SelectionOverlay
              range={selectionRange}
              pixelsPerSecond={pixelsPerSecond}
              isDraggingEdge={isDraggingRangeEdge}
              onStartHandleMouseDown={(e, fixedEnd) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                setIsDraggingRangeEdge(true);
                dragRef.current = { type: 'range-edge', fixedTime: fixedEnd };
                updateAutoScrollPointer(e.clientX, e.clientY);
              }}
              onEndHandleMouseDown={(e, fixedStart) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                setIsDraggingRangeEdge(true);
                dragRef.current = { type: 'range-edge', fixedTime: fixedStart };
                updateAutoScrollPointer(e.clientX, e.clientY);
              }}
            />

            {snapGuideTime !== null && (
              <div
                className="snap-guide-line"
                style={{ left: `${timeToPixel(snapGuideTime, pixelsPerSecond)}px` }}
              />
            )}
          </div>

          <div
            className={`playhead-line ${!isPlaying && !isScrubbing ? 'is-smooth' : ''}`}
            style={{ left: `${timeToPixel(playheadTime, pixelsPerSecond)}px` }}
          >
            <div className="playhead-head" />
          </div>
        </div>
      </div>

      <SelectionBar
        range={selectionRange}
        onKeepSelection={onKeepSelection}
        onExtractSelection={onExtractSelection}
        onDeleteSelection={onDeleteSelection}
        onLoopSelection={onLoopSelection}
        onClear={() => onSelectionChange(null)}
      />
    </section>
  );
};
