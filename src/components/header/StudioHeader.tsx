import React from 'react';
import { Download, FolderOpen, HelpCircle, Redo2, ShieldCheck, Undo2 } from 'lucide-react';
import type { ProjectAudioSpecs } from '../../audio/timelineRenderer';
import { formatChannelLabel, formatSampleRate } from '../../utils/formatters';

interface StudioHeaderProps {
  hasAudio: boolean;
  isLoadingFile: boolean;
  specs: ProjectAudioSpecs;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenShortcuts: () => void;
  onOpenFiles: () => void;
  onOpenExport: () => void;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  hasAudio,
  isLoadingFile,
  specs,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenShortcuts,
  onOpenFiles,
  onOpenExport,
}) => {
  return (
    <header className="studio-header">
      <div className="header-left">
        <div className="brand-mark">
          <div className="brand-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="1.5" y="6" width="2" height="4" rx="1" fill="currentColor" />
              <rect x="4.5" y="3.5" width="2" height="9" rx="1" fill="currentColor" />
              <rect x="7.5" y="1.5" width="1.6" height="13" rx="0.8" fill="#d94626" />
              <rect x="10.2" y="4" width="2" height="8" rx="1" fill="currentColor" />
              <rect x="13" y="6" width="1.8" height="4" rx="0.9" fill="currentColor" />
            </svg>
          </div>
          <span className="brand-name">Cutline</span>
        </div>

        {hasAudio && (
          <>
            <div className="header-divider" />
            <div className="spec-row" aria-label="Original audio format specifications">
              <span className="spec-chip mono">{formatSampleRate(specs.sampleRate)}</span>
              <span className="spec-chip mono">
                {specs.isFloat ? '32-bit Float' : `${specs.bitDepth}-bit`}
              </span>
              <span className="spec-chip">{formatChannelLabel(specs.numChannels)}</span>
              <span className="spec-chip spec-chip-lossless">
                <ShieldCheck size={13} />
                Original Quality Ready
              </span>
            </div>
          </>
        )}
      </div>

      <div className="header-right">
        <button
          type="button"
          className="icon-btn"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={17} />
        </button>

        <button
          type="button"
          className="icon-btn"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 size={17} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenShortcuts}
          title="Keyboard shortcuts"
          aria-label="Keyboard shortcuts"
        >
          <HelpCircle size={17} />
        </button>

        <div className="header-divider" />

        <button
          type="button"
          className="btn btn-secondary"
          onClick={onOpenFiles}
          disabled={isLoadingFile}
        >
          <FolderOpen size={15} />
          {hasAudio ? 'Add Audio' : 'Open Audio'}
        </button>

        <button
          type="button"
          className="btn btn-primary"
          disabled={!hasAudio}
          onClick={onOpenExport}
        >
          <Download size={15} />
          Export Original Quality
        </button>
      </div>
    </header>
  );
};
