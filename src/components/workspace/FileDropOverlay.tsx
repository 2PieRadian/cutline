import React from 'react';
import { Upload } from 'lucide-react';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';

interface FileDropOverlayProps {
  isOpen: boolean;
}

export const FileDropOverlay: React.FC<FileDropOverlayProps> = ({ isOpen }) => {
  const { shouldRender, isClosing } = useAnimatedVisibility(isOpen, 160);
  if (!shouldRender) return null;

  return (
    <div className={`drop-overlay ${isClosing ? 'is-closing' : ''}`}>
      <Upload size={34} color="#1d5ce5" />
      <div className="drop-overlay-title">Drop audio files to add to timeline</div>
      <div className="drop-overlay-sub">
        WAV, FLAC, MP3, M4A, OGG — decoded locally at native sample rate
      </div>
    </div>
  );
};
