import React from 'react';
import { Upload } from 'lucide-react';

export const FileDropOverlay: React.FC = () => {
  return (
    <div className="drop-overlay">
      <Upload size={34} color="#1d5ce5" />
      <div className="drop-overlay-title">Drop audio files to add to timeline</div>
      <div className="drop-overlay-sub">
        WAV, FLAC, MP3, M4A, OGG — decoded locally at native sample rate
      </div>
    </div>
  );
};
