import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, GripVertical, Plus } from 'lucide-react';
import { CLIP_PALETTE } from '../../constants/studio';
import type { AudioClip } from '../../types/audio';
import { sortClipsByStart } from '../../utils/clipOperations';
import { formatShortTime } from '../../utils/formatters';

interface SequenceStripProps {
  clips: AudioClip[];
  selectedClipId: string | null;
  onSelectClip: (clipId: string) => void;
  onReorderClips: (fromIndex: number, toIndex: number) => void;
  onAddAudioClick: () => void;
}

export const SequenceStrip: React.FC<SequenceStripProps> = ({
  clips,
  selectedClipId,
  onSelectClip,
  onReorderClips,
  onAddAudioClick,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const ordered = sortClipsByStart(clips);

  return (
    <div className="sequence-strip" aria-label="Part playback order">
      <span className="sequence-label">Parts order ({ordered.length})</span>

      <div className="sequence-list">
        {ordered.map((clip, idx) => {
          const isSelected = clip.id === selectedClipId;
          const isDragOver = overIndex === idx && dragIndex !== null && dragIndex !== idx;
          const dotColor = (CLIP_PALETTE[clip.color] ?? CLIP_PALETTE.cobalt).dot;

          return (
            <div
              key={clip.id}
              draggable
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', clip.id);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (overIndex !== idx) setOverIndex(idx);
              }}
              onDragLeave={() => {
                if (overIndex === idx) setOverIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  onReorderClips(dragIndex, idx);
                }
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              onClick={() => onSelectClip(clip.id)}
              className={`sequence-card ${isSelected ? 'is-selected' : ''} ${
                isDragOver ? 'is-drag-over' : ''
              }`}
              title="Drag to reorder parts, or click arrows"
            >
              <GripVertical size={13} color="#8b95a7" />
              <span className="sequence-index">{idx + 1}</span>
              <span className="clip-color-dot" style={{ background: dotColor }} />
              <span className="sequence-name">{clip.name}</span>
              {(clip.muted || Math.abs(clip.gain - 1) > 0.01) && (
                <span className="sequence-vol-tag">
                  {clip.muted ? 'Mute' : `${Math.round(clip.gain * 100)}%`}
                </span>
              )}
              <span className="sequence-dur">{formatShortTime(clip.duration)}</span>

              <div className="sequence-arrows" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="seq-arrow-btn"
                  disabled={idx === 0}
                  aria-label={`Move ${clip.name} earlier`}
                  title="Move left"
                  onClick={() => onReorderClips(idx, idx - 1)}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  className="seq-arrow-btn"
                  disabled={idx === ordered.length - 1}
                  aria-label={`Move ${clip.name} later`}
                  title="Move right"
                  onClick={() => onReorderClips(idx, idx + 1)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          className="btn btn-sm btn-secondary btn-pill"
          onClick={onAddAudioClick}
          title="Add another audio file to arrange alongside existing parts"
        >
          <Plus size={14} />
          Add audio
        </button>
      </div>
    </div>
  );
};
