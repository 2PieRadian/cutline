import React from 'react';
import { Music2, Plus } from 'lucide-react';

interface EmptyWorkspaceProps {
  isLoadingFile: boolean;
  onOpenFiles: () => void;
  onLoadSample: () => void;
}

export const EmptyWorkspace: React.FC<EmptyWorkspaceProps> = ({
  isLoadingFile,
  onOpenFiles,
  onLoadSample,
}) => {
  return (
    <main className="empty-stage">
      <div className="empty-drop-card">
        <div className="empty-icon-box" aria-hidden="true">
          <Music2 size={26} />
        </div>
        <h1 className="empty-title">Cut, clip, and arrange audio without losing quality</h1>
        <p className="empty-desc">
          Drop one or more audio files here. Split at any moment, trim edges, drag parts into any
          order, and save uncompressed original-quality audio directly in your browser.
        </p>
        <div className="empty-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onOpenFiles}
            disabled={isLoadingFile}
          >
            <Plus size={16} />
            {isLoadingFile ? 'Loading audio...' : 'Open Audio File'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onLoadSample}
            disabled={isLoadingFile}
          >
            Try with Sample Audio
          </button>
        </div>
        <div className="empty-formats">
          <span className="format-pill">WAV (16 / 24 / 32-bit)</span>
          <span className="format-pill">FLAC</span>
          <span className="format-pill">MP3 (Direct Copy)</span>
          <span className="format-pill">M4A / AAC</span>
          <span className="format-pill">OGG</span>
        </div>
      </div>
    </main>
  );
};
