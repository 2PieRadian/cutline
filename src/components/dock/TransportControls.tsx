import React from 'react';
import {
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MeterLevels } from '../../audio/playbackEngine';
import { formatTimecode } from '../../utils/formatters';
import { LevelMeter } from './LevelMeter';

interface TransportControlsProps {
  hasAudio: boolean;
  isPlaying: boolean;
  playheadTime: number;
  totalDuration: number;
  loopEnabled: boolean;
  playbackRate: number;
  masterVolume: number;
  meterLevels: MeterLevels;
  onTogglePlay: () => void;
  onJumpStart: () => void;
  onSkipBy: (seconds: number) => void;
  onToggleLoop: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onMasterVolumeChange: (volume: number) => void;
}

export const TransportControls: React.FC<TransportControlsProps> = ({
  hasAudio,
  isPlaying,
  playheadTime,
  totalDuration,
  loopEnabled,
  playbackRate,
  masterVolume,
  meterLevels,
  onTogglePlay,
  onJumpStart,
  onSkipBy,
  onToggleLoop,
  onPlaybackRateChange,
  onMasterVolumeChange,
}) => {
  return (
    <div className="transport-panel">
      <div className="transport-buttons">
        <button
          type="button"
          className="icon-btn"
          disabled={!hasAudio}
          onClick={onJumpStart}
          title="Jump to start (Home)"
          aria-label="Jump to start"
        >
          <SkipBack size={17} />
        </button>

        <button
          type="button"
          className="icon-btn"
          disabled={!hasAudio}
          onClick={() => onSkipBy(-5)}
          title="Back 5 seconds (Left Arrow)"
          aria-label="Back 5 seconds"
        >
          <RotateCcw size={16} />
        </button>

        <button
          type="button"
          className="play-btn"
          disabled={!hasAudio}
          onClick={onTogglePlay}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
        </button>

        <button
          type="button"
          className="icon-btn"
          disabled={!hasAudio}
          onClick={() => onSkipBy(5)}
          title="Forward 5 seconds (Right Arrow)"
          aria-label="Forward 5 seconds"
        >
          <RotateCw size={16} />
        </button>

        <button
          type="button"
          className={`icon-btn ${loopEnabled ? 'is-active' : ''}`}
          disabled={!hasAudio}
          onClick={onToggleLoop}
          title="Loop playback (L)"
          aria-label="Toggle loop"
        >
          <Repeat size={16} />
        </button>
      </div>

      <div className="timecode-readout">
        <span className="timecode-current">{formatTimecode(playheadTime, true)}</span>
        <span className="timecode-total">/ {formatTimecode(totalDuration, true)}</span>
      </div>

      <select
        className="speed-select"
        value={playbackRate}
        disabled={!hasAudio}
        onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
        title="Preview playback speed (does not alter exported audio)"
        aria-label="Playback speed"
      >
        <option value={0.5}>0.5×</option>
        <option value={0.75}>0.75×</option>
        <option value={1}>1.0×</option>
        <option value={1.25}>1.25×</option>
        <option value={1.5}>1.5×</option>
        <option value={2}>2.0×</option>
      </select>

      <div className="master-volume" title={`Monitor volume: ${Math.round(masterVolume * 100)}%`}>
        {masterVolume === 0 ? (
          <VolumeX size={16} color="#666f80" />
        ) : (
          <Volume2 size={16} color="#474e5d" />
        )}
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={masterVolume}
          onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
          aria-label="Monitor volume"
        />
      </div>

      <LevelMeter levels={meterLevels} />
    </div>
  );
};
