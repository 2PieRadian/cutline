import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';
import { formatGainDb } from '../../utils/formatters';

interface ClipVolumePopoverProps {
  isOpen: boolean;
  clipName: string;
  gain: number;
  muted: boolean;
  alignLeft?: boolean;
  onChangeGain: (gain: number, commit: boolean) => void;
  onToggleMute: () => void;
  onCommit: () => void;
}

const VOLUME_PRESETS = [
  { label: '50%', value: 0.5 },
  { label: '100%', value: 1.0 },
  { label: '150%', value: 1.5 },
];

export const ClipVolumePopover: React.FC<ClipVolumePopoverProps> = ({
  isOpen,
  clipName,
  gain,
  muted,
  alignLeft = false,
  onChangeGain,
  onToggleMute,
  onCommit,
}) => {
  const { shouldRender, isClosing } = useAnimatedVisibility(isOpen, 150);
  if (!shouldRender) return null;

  const pct = Math.round(gain * 100);

  return (
    <div
      className={`clip-vol-popover ${alignLeft ? 'is-left-aligned' : ''} ${
        isClosing ? 'is-closing' : ''
      }`}
      style={alignLeft ? { left: 8, right: 'auto' } : undefined}
      role="dialog"
      aria-label={`Volume for ${clipName}`}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="clip-vol-popover-head">
        <span className="clip-vol-popover-title">Part volume</span>
        <span className="clip-vol-popover-readout mono">
          {muted ? 'Muted' : `${pct}% (${formatGainDb(gain)})`}
        </span>
      </div>

      <div className="clip-vol-slider-row">
        <button
          type="button"
          className={`icon-btn clip-vol-mute-btn ${muted ? 'is-active' : ''}`}
          onClick={onToggleMute}
          title={muted ? 'Unmute this part' : 'Mute this part'}
          aria-label={muted ? 'Unmute this part' : 'Mute this part'}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>

        <input
          type="range"
          className="clip-vol-range"
          min={0}
          max={2}
          step={0.01}
          value={muted ? 0 : gain}
          onChange={(e) => onChangeGain(Number(e.target.value), false)}
          onMouseUp={onCommit}
          onTouchEnd={onCommit}
          aria-label={`Volume slider for ${clipName}`}
        />
      </div>

      <div className="clip-vol-presets">
        {VOLUME_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className={`clip-vol-preset-btn ${
              !muted && Math.abs(gain - preset.value) < 0.01 ? 'is-active' : ''
            }`}
            onClick={() => onChangeGain(preset.value, true)}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
};
