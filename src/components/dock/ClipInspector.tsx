import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, SlidersHorizontal, VolumeX } from 'lucide-react';
import { CLIP_PALETTE, COLOR_CYCLE } from '../../constants/studio';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';
import type { AudioClip } from '../../types/audio';
import { formatGainDb } from '../../utils/formatters';

interface ClipInspectorProps {
  hasAudio: boolean;
  selectedClip: AudioClip | null;
  onUpdateSelectedClip: (updater: (clip: AudioClip) => AudioClip, commit?: boolean) => void;
  onCommitClipChange: () => void;
  onNormalizeSelectedClip: () => void;
  onResetSelectedClipEdits: () => void;
}

export const ClipInspector: React.FC<ClipInspectorProps> = ({
  hasAudio,
  selectedClip,
  onUpdateSelectedClip,
  onCommitClipChange,
  onNormalizeSelectedClip,
  onResetSelectedClipEdits,
}) => {
  const [renderedClip, setRenderedClip] = useState<AudioClip | null>(selectedClip);
  const { shouldRender, isClosing } = useAnimatedVisibility(Boolean(selectedClip), 180);

  useEffect(() => {
    if (selectedClip) setRenderedClip(selectedClip);
  }, [selectedClip]);

  const showEmpty = !selectedClip;
  const maxFade = renderedClip ? Math.min(5, Math.max(0.1, renderedClip.duration / 2)) : 2;

  return (
    <div className="inspector-host">
      {showEmpty && (
        <div className="inspector-panel inspector-panel-empty">
          <span className="inspector-empty">
            {hasAudio
              ? 'Click any audio part on the timeline to adjust its name, volume, fades, or direction.'
              : 'Open an audio file to inspect and edit parts.'}
          </span>
        </div>
      )}

      {shouldRender && renderedClip && (
        <div className={`inspector-panel inspector-panel-active ${isClosing ? 'is-closing' : ''}`}>
      <div className="inspector-field">
        <label className="inspector-label" htmlFor="clip-name-input">
          Part name
        </label>
        <input
          id="clip-name-input"
          type="text"
          className="inspector-name-input"
          value={renderedClip.name}
          onChange={(e) => onUpdateSelectedClip((c) => ({ ...c, name: e.target.value }), false)}
          onBlur={onCommitClipChange}
        />
      </div>

      <div className="inspector-field">
        <span className="inspector-label">Tag</span>
        <div className="color-dots" role="radiogroup" aria-label="Part color tag">
          {COLOR_CYCLE.map((colorId) => {
            const entry = CLIP_PALETTE[colorId];
            return (
              <button
                key={colorId}
                type="button"
                className={`color-dot-btn ${renderedClip.color === colorId ? 'is-active' : ''}`}
                style={{ background: entry.dot }}
                title={entry.label}
                aria-label={entry.label}
                onClick={() => onUpdateSelectedClip((c) => ({ ...c, color: colorId }), true)}
              />
            );
          })}
        </div>
      </div>

      <div className="inspector-field">
        <label className="inspector-label" htmlFor="clip-volume-range">
          <span>Volume</span>
          <button
            type="button"
            className="inspector-value inspector-reset-link"
            title="Click to reset to original 100%"
            onClick={() => onUpdateSelectedClip((c) => ({ ...c, gain: 1, muted: false }), true)}
          >
            {renderedClip.muted
              ? 'Muted'
              : `${Math.round(renderedClip.gain * 100)}% (${formatGainDb(renderedClip.gain)})`}
          </button>
        </label>
        <input
          id="clip-volume-range"
          type="range"
          className="inspector-range"
          min={0}
          max={2}
          step={0.01}
          value={renderedClip.muted ? 0 : renderedClip.gain}
          onChange={(e) => {
            const nextGain = Number(e.target.value);
            onUpdateSelectedClip(
              (c) => ({ ...c, gain: nextGain, muted: nextGain <= 0.001 }),
              false
            );
          }}
          onMouseUp={onCommitClipChange}
        />
      </div>

      <div className="inspector-field">
        <label className="inspector-label" htmlFor="clip-fadein-range">
          <span>Fade in</span>
          <span className="inspector-value">{renderedClip.fadeIn.toFixed(2)}s</span>
        </label>
        <input
          id="clip-fadein-range"
          type="range"
          className="inspector-range"
          min={0}
          max={maxFade}
          step={0.05}
          value={renderedClip.fadeIn}
          onChange={(e) =>
            onUpdateSelectedClip((c) => ({ ...c, fadeIn: Number(e.target.value) }), false)
          }
          onMouseUp={onCommitClipChange}
        />
      </div>

      <div className="inspector-field">
        <label className="inspector-label" htmlFor="clip-fadeout-range">
          <span>Fade out</span>
          <span className="inspector-value">{renderedClip.fadeOut.toFixed(2)}s</span>
        </label>
        <input
          id="clip-fadeout-range"
          type="range"
          className="inspector-range"
          min={0}
          max={maxFade}
          step={0.05}
          value={renderedClip.fadeOut}
          onChange={(e) =>
            onUpdateSelectedClip((c) => ({ ...c, fadeOut: Number(e.target.value) }), false)
          }
          onMouseUp={onCommitClipChange}
        />
      </div>

      <div className="inspector-actions">
        <button
          type="button"
          className={`tool-btn ${renderedClip.muted ? 'is-active' : ''}`}
          onClick={() => onUpdateSelectedClip((c) => ({ ...c, muted: !c.muted }), true)}
          title="Mute or unmute this part"
        >
          <VolumeX size={15} />
          {renderedClip.muted ? 'Unmute' : 'Mute'}
        </button>

        <button
          type="button"
          className={`tool-btn ${renderedClip.reversed ? 'is-active' : ''}`}
          onClick={() => onUpdateSelectedClip((c) => ({ ...c, reversed: !c.reversed }), true)}
          title="Play this part backwards"
        >
          <ArrowLeftRight size={15} />
          Reverse
        </button>

        <button
          type="button"
          className="tool-btn"
          onClick={onNormalizeSelectedClip}
          title="Match peak loudness cleanly to -0.5 dB without distortion"
        >
          <SlidersHorizontal size={15} />
          Normalize
        </button>

        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={onResetSelectedClipEdits}
          title="Reset volume, fades, mute, and reverse back to original"
        >
          Reset
        </button>
      </div>
    </div>
      )}
    </div>
  );
};
