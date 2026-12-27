import React from 'react';
import {
  AlignHorizontalSpaceAround,
  Copy,
  Magnet,
  Maximize2,
  MousePointer2,
  PauseCircle,
  Scissors,
  Slice,
  TextSelect,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ToolMode } from '../../types/audio';

interface ActionToolbarProps {
  hasAudio: boolean;
  clipCount: number;
  hasSelectedClip: boolean;
  hasSelectionRange: boolean;
  toolMode: ToolMode;
  snapEnabled: boolean;
  pixelsPerSecond: number;
  onToolModeChange: (mode: ToolMode) => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onInsertPause: () => void;
  onDelete: () => void;
  onToggleSnap: () => void;
  onCloseGaps: () => void;
  onExtractSelection: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomChange: (pxPerSec: number) => void;
  onZoomFit: () => void;
}

export const ActionToolbar: React.FC<ActionToolbarProps> = ({
  hasAudio,
  clipCount,
  hasSelectedClip,
  hasSelectionRange,
  toolMode,
  snapEnabled,
  pixelsPerSecond,
  onToolModeChange,
  onSplit,
  onDuplicate,
  onInsertPause,
  onDelete,
  onToggleSnap,
  onCloseGaps,
  onExtractSelection,
  onZoomIn,
  onZoomOut,
  onZoomChange,
  onZoomFit,
}) => {
  return (
    <div className="studio-toolbar" role="toolbar" aria-label="Audio editing tools">
      <div className="toolbar-group">
        <div className="pill-switch" role="group" aria-label="Editing mode">
          <button
            type="button"
            className={`pill-switch-btn ${toolMode === 'arrange' ? 'is-active' : ''}`}
            onClick={() => onToolModeChange('arrange')}
            title="Click and drag audio parts to move, trim, or rearrange (V)"
          >
            <MousePointer2 size={14} />
            Arrange Parts
          </button>
          <button
            type="button"
            className={`pill-switch-btn ${toolMode === 'range' ? 'is-active' : ''}`}
            onClick={() => onToolModeChange('range')}
            title="Drag across the waveform to highlight a section to keep or cut out (R)"
          >
            <TextSelect size={14} />
            Select Range
          </button>
        </div>

        <div className="toolbar-sep" />

        <button
          type="button"
          className="tool-btn is-split"
          disabled={!hasAudio}
          onClick={onSplit}
          title="Cut the audio into two movable parts at the red playhead line (S)"
        >
          <Scissors size={15} />
          Split at Playhead
          <span className="kbd-hint">S</span>
        </button>

        <button
          type="button"
          className="tool-btn"
          disabled={!hasSelectedClip}
          onClick={onDuplicate}
          title="Duplicate the selected part (D)"
        >
          <Copy size={15} />
          Duplicate
        </button>

        <button
          type="button"
          className="tool-btn"
          disabled={!hasAudio}
          onClick={onInsertPause}
          title="Insert 1 second of silence after the selected part or playhead"
        >
          <PauseCircle size={15} />
          Add 1s Pause
        </button>

        <button
          type="button"
          className="tool-btn"
          disabled={!hasSelectedClip}
          onClick={onDelete}
          title="Remove the selected part (Delete)"
        >
          <Trash2 size={15} />
          Delete
        </button>

        <div className="toolbar-sep" />

        <button
          type="button"
          className={`tool-btn ${snapEnabled ? 'is-active' : ''}`}
          disabled={!hasAudio}
          onClick={onToggleSnap}
          title="Magnetically snap parts cleanly to edges and playhead"
        >
          <Magnet size={15} />
          Snap
        </button>

        <button
          type="button"
          className="tool-btn"
          disabled={clipCount < 2}
          onClick={onCloseGaps}
          title="Pack all parts together back-to-back with no silent gaps"
        >
          <AlignHorizontalSpaceAround size={15} />
          Close Gaps
        </button>

        {hasSelectionRange && (
          <>
            <div className="toolbar-sep" />
            <button
              type="button"
              className="tool-btn is-active"
              onClick={onExtractSelection}
              title="Turn highlighted range into an independent part"
            >
              <Slice size={15} />
              Extract Part
            </button>
          </>
        )}
      </div>

      <div className="toolbar-group">
        <button
          type="button"
          className="icon-btn"
          disabled={!hasAudio}
          onClick={onZoomOut}
          title="Zoom out (-)"
          aria-label="Zoom out"
        >
          <ZoomOut size={16} />
        </button>
        <input
          type="range"
          className="zoom-slider"
          min={10}
          max={400}
          step={5}
          disabled={!hasAudio}
          value={Math.min(400, Math.round(pixelsPerSecond))}
          onChange={(e) => onZoomChange(Number(e.target.value))}
          aria-label="Timeline zoom"
        />
        <button
          type="button"
          className="icon-btn"
          disabled={!hasAudio}
          onClick={onZoomIn}
          title="Zoom in (+)"
          aria-label="Zoom in"
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          className="tool-btn"
          disabled={!hasAudio}
          onClick={onZoomFit}
          title="Fit entire audio to window (0)"
        >
          <Maximize2 size={14} />
          Fit
        </button>
      </div>
    </div>
  );
};
