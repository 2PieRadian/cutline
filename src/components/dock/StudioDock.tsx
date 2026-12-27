import React from 'react';
import type { MeterLevels } from '../../audio/playbackEngine';
import { useSmoothHeight } from '../../hooks/useSmoothHeight';
import type { AudioClip } from '../../types/audio';
import { ClipInspector } from './ClipInspector';
import { TransportControls } from './TransportControls';

interface StudioDockProps {
  hasAudio: boolean;
  isPlaying: boolean;
  playheadTime: number;
  totalDuration: number;
  loopEnabled: boolean;
  playbackRate: number;
  masterVolume: number;
  meterLevels: MeterLevels;
  selectedClip: AudioClip | null;
  onTogglePlay: () => void;
  onJumpStart: () => void;
  onSkipBy: (seconds: number) => void;
  onToggleLoop: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onMasterVolumeChange: (volume: number) => void;
  onUpdateSelectedClip: (updater: (clip: AudioClip) => AudioClip, commit?: boolean) => void;
  onCommitClipChange: () => void;
  onNormalizeSelectedClip: () => void;
  onResetSelectedClipEdits: () => void;
}

export const StudioDock: React.FC<StudioDockProps> = ({
  hasAudio,
  isPlaying,
  playheadTime,
  totalDuration,
  loopEnabled,
  playbackRate,
  masterVolume,
  meterLevels,
  selectedClip,
  onTogglePlay,
  onJumpStart,
  onSkipBy,
  onToggleLoop,
  onPlaybackRateChange,
  onMasterVolumeChange,
  onUpdateSelectedClip,
  onCommitClipChange,
  onNormalizeSelectedClip,
  onResetSelectedClipEdits,
}) => {
  const { innerRef, height, animateReady } = useSmoothHeight<HTMLDivElement>();

  return (
    <footer
      className={`studio-dock ${animateReady ? 'is-height-animated' : ''}`}
      style={height !== undefined ? { height: `${height}px` } : undefined}
      aria-label="Playback and part controls"
    >
      <div ref={innerRef} className="studio-dock-inner">
        <TransportControls
          hasAudio={hasAudio}
          isPlaying={isPlaying}
          playheadTime={playheadTime}
          totalDuration={totalDuration}
          loopEnabled={loopEnabled}
          playbackRate={playbackRate}
          masterVolume={masterVolume}
          meterLevels={meterLevels}
          onTogglePlay={onTogglePlay}
          onJumpStart={onJumpStart}
          onSkipBy={onSkipBy}
          onToggleLoop={onToggleLoop}
          onPlaybackRateChange={onPlaybackRateChange}
          onMasterVolumeChange={onMasterVolumeChange}
        />

        <ClipInspector
          hasAudio={hasAudio}
          selectedClip={selectedClip}
          onUpdateSelectedClip={onUpdateSelectedClip}
          onCommitClipChange={onCommitClipChange}
          onNormalizeSelectedClip={onNormalizeSelectedClip}
          onResetSelectedClipEdits={onResetSelectedClipEdits}
        />
      </div>
    </footer>
  );
};
