import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { CLIP_PALETTE } from '../../constants/studio';
import type { AudioClip } from '../../types/audio';
import { formatShortTime } from '../../utils/formatters';
import { ClipVolumePopover } from './ClipVolumePopover';

interface ClipBlockProps {
  clip: AudioClip;
  leftPx: number;
  widthPx: number;
  topPx: number;
  heightPx: number;
  pixelsPerSecond: number;
  isSelected: boolean;
  isVolumeOpen: boolean;
  onToggleVolumePopover: () => void;
  onChangeGain: (gain: number, commit: boolean) => void;
  onToggleMute: () => void;
  onCommitVolume: () => void;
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
  isVolumeOpen,
  onToggleVolumePopover,
  onChangeGain,
  onToggleMute,
  onCommitVolume,
  onBodyMouseDown,
  onTrimLeftMouseDown,
  onTrimRightMouseDown,
  onFadeInMouseDown,
  onFadeOutMouseDown,
}) => {
  const palette = CLIP_PALETTE[clip.color] ?? CLIP_PALETTE.cobalt;
  const fadeInPx = clip.fadeIn * pixelsPerSecond;
  const fadeOutPx = clip.fadeOut * pixelsPerSecond;
  const volPct = Math.round(clip.gain * 100);
  const isGainAdjusted = clip.muted || Math.abs(clip.gain - 1) > 0.01;

  return (
    <div
      className={`clip-box ${isSelected ? 'is-selected' : ''} ${clip.muted ? 'is-muted' : ''} ${
        isVolumeOpen ? 'has-popover' : ''
      }`}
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

          {widthPx > 100 && (
            <div className="clip-meta-badges">
              {clip.reversed && <span className="clip-flag-tag">Rev</span>}

              <button
                type="button"
                className={`clip-vol-btn ${isGainAdjusted ? 'is-adjusted' : ''} ${
                  isVolumeOpen ? 'is-open' : ''
                }`}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVolumePopover();
                }}
                title="Adjust volume for this part"
                aria-label={`Adjust volume for ${clip.name}`}
                aria-expanded={isVolumeOpen}
              >
                {clip.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                <span className="mono">{clip.muted ? 'Mute' : `${volPct}%`}</span>
              </button>

              {widthPx > 175 && (
                <span className="clip-duration-tag">{formatShortTime(clip.duration)}</span>
              )}
            </div>
          )}
        </div>
      )}

      {isVolumeOpen && (
        <ClipVolumePopover
          clipName={clip.name}
          gain={clip.gain}
          muted={clip.muted}
          alignLeft={leftPx + widthPx < 250}
          onChangeGain={onChangeGain}
          onToggleMute={onToggleMute}
          onCommit={onCommitVolume}
        />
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
