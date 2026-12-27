import React from 'react';
import { CLIP_PALETTE } from '../../constants/studio';
import type { AudioClip } from '../../types/audio';
import { formatShortTime } from '../../utils/formatters';

interface ClipBlockProps {
  clip: AudioClip;
  leftPx: number;
  widthPx: number;
  topPx: number;
  heightPx: number;
  pixelsPerSecond: number;
  isSelected: boolean;
  onBodyMouseDown: (e: React.MouseEvent) => void;
  onTrimLeftMouseDown: (e: React.MouseEvent) => void;
  onTrimRightMouseDown: (e: React.MouseEvent) => void;
  onFadeInMouseDown: (e: React.MouseEvent) => void;
  onFadeOutMouseDown: (e: React.MouseEvent) => void;
}

export const ClipBlock: React.FC<ClipBlockProps> = ({
  clip,
  leftPx,
  widthPx,
  topPx,
  heightPx,
  pixelsPerSecond,
  isSelected,
  onBodyMouseDown,
  onTrimLeftMouseDown,
  onTrimRightMouseDown,
  onFadeInMouseDown,
  onFadeOutMouseDown,
}) => {
  const palette = CLIP_PALETTE[clip.color] ?? CLIP_PALETTE.cobalt;
  const fadeInPx = clip.fadeIn * pixelsPerSecond;
  const fadeOutPx = clip.fadeOut * pixelsPerSecond;

  return (
    <div
      className={`clip-box ${isSelected ? 'is-selected' : ''} ${clip.muted ? 'is-muted' : ''}`}
      style={{
        left: `${leftPx}px`,
        width: `${widthPx}px`,
        top: `${topPx}px`,
        height: `${heightPx}px`,
        ['--clip-border' as string]: palette.border,
      }}
      onMouseDown={onBodyMouseDown}
      title={`${clip.name} (${formatShortTime(clip.duration)}) — drag to move horizontally or vertically across tracks, drag edges to trim`}
    >
      {widthPx > 46 && (
        <div className="clip-header">
          <div className="clip-label-group">
            <span className="clip-color-dot" style={{ background: palette.dot }} />
            <span className="clip-title">{clip.name}</span>
          </div>
          {widthPx > 125 && (
            <div className="clip-meta-badges">
              {clip.reversed && <span className="clip-flag-tag">Rev</span>}
              {clip.muted && <span className="clip-flag-tag">Muted</span>}
              {Math.abs(clip.gain - 1) > 0.01 && (
                <span className="clip-flag-tag mono">{Math.round(clip.gain * 100)}%</span>
              )}
              <span className="clip-duration-tag">{formatShortTime(clip.duration)}</span>
            </div>
          )}
        </div>
      )}

      <div
        className="trim-handle trim-handle-left"
        title="Drag to trim start"
        onMouseDown={onTrimLeftMouseDown}
      />

      <div
        className="trim-handle trim-handle-right"
        title="Drag to trim end"
        onMouseDown={onTrimRightMouseDown}
      />

      {widthPx > 60 && (
        <>
          <div
            className="fade-handle"
            style={{ left: `${Math.max(4, Math.min(widthPx / 2 - 7, fadeInPx + 2))}px` }}
            title={`Fade in: ${clip.fadeIn.toFixed(2)}s (drag horizontally)`}
            onMouseDown={onFadeInMouseDown}
          />
          <div
            className="fade-handle"
            style={{ right: `${Math.max(4, Math.min(widthPx / 2 - 7, fadeOutPx + 2))}px` }}
            title={`Fade out: ${clip.fadeOut.toFixed(2)}s (drag horizontally)`}
            onMouseDown={onFadeOutMouseDown}
          />
        </>
      )}
    </div>
  );
};
