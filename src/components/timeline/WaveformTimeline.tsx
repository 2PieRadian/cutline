import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MIN_CLIP_DURATION, TIMELINE_LEFT_PADDING_PX } from '../../constants/studio';
import type { AudioClip, SourceAudioFile, TimeRange, ToolMode } from '../../types/audio';
import { clamp } from '../../utils/formatters';
import { drawTimeRuler, drawWaveforms, pixelToTime, timeToPixel } from './canvasRenderer';
import { ClipBlock } from './ClipBlock';
import { SelectionBar } from './SelectionBar';

interface WaveformTimelineProps {
  clips: AudioClip[];
  sources: Record<string, SourceAudioFile>;
  selectedClipId: string | null;
  playheadTime: number;
  selectionRange: TimeRange | null;
  toolMode: ToolMode;
  pixelsPerSecond: number;
  snapEnabled: boolean;
  totalDuration: number;
  onSelectClip: (clipId: string | null) => void;
  onSeek: (time: number) => void;
  onUpdateClip: (clipId: string, updater: (clip: AudioClip) => AudioClip, commitHistory?: boolean) => void;
  onCommitClipSnapshot: () => void;
  onSelectionChange: (range: TimeRange | null) => void;
  onKeepSelection: () => void;
  onDeleteSelection: () => void;
  onExtractSelection: () => void;
  onLoopSelection: () => void;
  onWheelZoom: (deltaY: number) => void;
}

type DragAction =
  | { type: 'move'; clipId: string; startClientX: number; initialStartTime: number; clipDuration: number }
  | { type: 'trim-left'; clipId: string; startClientX: number; initialStartTime: number; initialSourceStart: number; initialDuration: number }
  | { type: 'trim-right'; clipId: string; startClientX: number; initialSourceStart: number; initialDuration: number; sourceDuration: number }
  | { type: 'fade-in'; clipId: string; startClientX: number; initialFadeIn: number; clipDuration: number }
  | { type: 'fade-out'; clipId: string; startClientX: number; initialFadeOut: number; clipDuration: number }
  | { type: 'range'; anchorTime: number }
  | { type: 'scrub' };

export const WaveformTimeline: React.FC<WaveformTimelineProps> = ({
  clips,
  sources,
  selectedClipId,
  playheadTime,
  selectionRange,
  toolMode,
  pixelsPerSecond,
  snapEnabled,
  totalDuration,
  onSelectClip,
  onSeek,
  onUpdateClip,
  onCommitClipSnapshot,
  onSelectionChange,
  onKeepSelection,
  onDeleteSelection,
  onExtractSelection,
  onLoopSelection,
  onWheelZoom,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<DragAction | null>(null);

  const [viewportWidth, setViewportWidth] = useState(960);
  const [trackHeight, setTrackHeight] = useState(280);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [snapGuideTime, setSnapGuideTime] = useState<number | null>(null);

  const timelineDuration = Math.max(totalDuration + 4, 12);
  const contentWidth = Math.max(
    viewportWidth,
    Math.ceil(TIMELINE_LEFT_PADDING_PX * 2 + timelineDuration * pixelsPerSecond)
  );

  useEffect(() => {
    const el = scrollRef.current;
    const trackEl = trackRef.current;
    if (!el || !trackEl) return;

    const updateSize = () => {
      setViewportWidth(el.clientWidth);
      setTrackHeight(trackEl.clientHeight);
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    observer.observe(trackEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (rulerCanvasRef.current) {
      drawTimeRuler(rulerCanvasRef.current, viewportWidth, scrollLeft, pixelsPerSecond);
    }
  }, [pixelsPerSecond, scrollLeft, viewportWidth]);

  useEffect(() => {
    if (waveCanvasRef.current) {
      drawWaveforms(waveCanvasRef.current, clips, sources, viewportWidth, trackHeight, scrollLeft, pixelsPerSecond);
    }
  }, [clips, pixelsPerSecond, scrollLeft, sources, trackHeight, viewportWidth]);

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

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.type === 'scrub') {
        onSeek(clientXToTime(e.clientX));
        return;
      }

      if (drag.type === 'range') {
        const currentT = clientXToTime(e.clientX);
        const start = Math.min(drag.anchorTime, currentT);
        const end = Math.max(drag.anchorTime, currentT);
        onSelectionChange(end - start > 0.02 ? { start, end } : null);
        return;
      }

      const deltaSec = (e.clientX - drag.startClientX) / pixelsPerSecond;

      if (drag.type === 'move') {
        const rawStart = Math.max(0, drag.initialStartTime + deltaSec);
        const { time, snappedTo } = applySnap(rawStart, drag.clipId, drag.clipDuration);
        setSnapGuideTime(snappedTo);
        onUpdateClip(drag.clipId, (c) => ({ ...c, startTime: time }), false);
      } else if (drag.type === 'trim-left') {
        const clampedDelta = clamp(deltaSec, -drag.initialSourceStart, drag.initialDuration - MIN_CLIP_DURATION);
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
    };

    const handleMouseUp = () => {
      const drag = dragRef.current;
      if (!drag) return;
      const shouldCommit = drag.type !== 'scrub' && drag.type !== 'range';
      dragRef.current = null;
      setSnapGuideTime(null);
      if (shouldCommit) onCommitClipSnapshot();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [applySnap, clientXToTime, onCommitClipSnapshot, onSeek, onSelectionChange, onUpdateClip, pixelsPerSecond]);

  const handleRulerMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    onSeek(clientXToTime(e.clientX));
    dragRef.current = { type: 'scrub' };
  };

  const handleTrackMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const t = clientXToTime(e.clientX);
    if (toolMode === 'range' || e.shiftKey) {
      onSeek(t);
      onSelectionChange(null);
      dragRef.current = { type: 'range', anchorTime: t };
      return;
    }
    onSelectClip(null);
    onSelectionChange(null);
    onSeek(t);
    dragRef.current = { type: 'scrub' };
  };

  const handleClipBodyMouseDown = (e: React.MouseEvent, clip: AudioClip) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const t = clientXToTime(e.clientX);

    if (toolMode === 'range' || e.shiftKey) {
      onSeek(t);
      onSelectionChange(null);
      dragRef.current = { type: 'range', anchorTime: t };
      return;
    }

    onSelectClip(clip.id);
    onSeek(t);
    dragRef.current = {
      type: 'move',
      clipId: clip.id,
      startClientX: e.clientX,
      initialStartTime: clip.startTime,
      clipDuration: clip.duration,
    };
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
        <div className="timeline-inner" style={{ width: `${contentWidth}px` }}>
          <div className="timeline-ruler" onMouseDown={handleRulerMouseDown}>
            <canvas
              ref={rulerCanvasRef}
              className="ruler-canvas"
              style={{ transform: `translate3d(${scrollLeft}px, 0, 0)` }}
            />
          </div>

          <div
            ref={trackRef}
            className={`timeline-track-area ${toolMode === 'range' ? 'mode-range' : ''}`}
            onMouseDown={handleTrackMouseDown}
          >
            <canvas
              ref={waveCanvasRef}
              className="waveform-canvas"
              style={{ transform: `translate3d(${scrollLeft}px, 0, 0)` }}
            />

            {clips.map((clip) => {
              const src = sources[clip.sourceId];
              if (!src) return null;
              return (
                <ClipBlock
                  key={clip.id}
                  clip={clip}
                  leftPx={timeToPixel(clip.startTime, pixelsPerSecond)}
                  widthPx={Math.max(8, clip.duration * pixelsPerSecond)}
                  pixelsPerSecond={pixelsPerSecond}
                  isSelected={clip.id === selectedClipId}
                  onBodyMouseDown={(e) => handleClipBodyMouseDown(e, clip)}
                  onTrimLeftMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    dragRef.current = {
                      type: 'trim-left',
                      clipId: clip.id,
                      startClientX: e.clientX,
                      initialStartTime: clip.startTime,
                      initialSourceStart: clip.sourceStart,
                      initialDuration: clip.duration,
                    };
                  }}
                  onTrimRightMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    dragRef.current = {
                      type: 'trim-right',
                      clipId: clip.id,
                      startClientX: e.clientX,
                      initialSourceStart: clip.sourceStart,
                      initialDuration: clip.duration,
                      sourceDuration: src.duration,
                    };
                  }}
                  onFadeInMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectClip(clip.id);
                    dragRef.current = {
                      type: 'fade-in',
                      clipId: clip.id,
                      startClientX: e.clientX,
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
                      initialFadeOut: clip.fadeOut,
                      clipDuration: clip.duration,
                    };
                  }}
                />
              );
            })}

            {selectionRange && (
              <div
                className="selection-overlay"
                style={{
                  left: `${timeToPixel(selectionRange.start, pixelsPerSecond)}px`,
                  width: `${Math.max(2, (selectionRange.end - selectionRange.start) * pixelsPerSecond)}px`,
                }}
              />
            )}

            {snapGuideTime !== null && (
              <div
                className="snap-guide-line"
                style={{ left: `${timeToPixel(snapGuideTime, pixelsPerSecond)}px` }}
              />
            )}
          </div>

          <div
            className="playhead-line"
            style={{ left: `${timeToPixel(playheadTime, pixelsPerSecond)}px` }}
          >
            <div className="playhead-head" />
          </div>
        </div>
      </div>

      {selectionRange && selectionRange.end - selectionRange.start > 0.02 && (
        <SelectionBar
          range={selectionRange}
          onKeepSelection={onKeepSelection}
          onExtractSelection={onExtractSelection}
          onDeleteSelection={onDeleteSelection}
          onLoopSelection={onLoopSelection}
          onClear={() => onSelectionChange(null)}
        />
      )}
    </section>
  );
};
