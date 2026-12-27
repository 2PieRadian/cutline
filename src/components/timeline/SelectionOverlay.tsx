import React from 'react';
import type { TimeRange } from '../../types/audio';
import { formatTimecode } from '../../utils/formatters';

interface SelectionOverlayProps {
  range: TimeRange;
  leftPx: number;
  widthPx: number;
  isDraggingEdge: boolean;
  onStartHandleMouseDown: (e: React.MouseEvent) => void;
  onEndHandleMouseDown: (e: React.MouseEvent) => void;
}

export const SelectionOverlay: React.FC<SelectionOverlayProps> = ({
  range,
  leftPx,
  widthPx,
  isDraggingEdge,
  onStartHandleMouseDown,
  onEndHandleMouseDown,
}) => {
  return (
    <div
      className={`selection-overlay ${isDraggingEdge ? 'is-dragging' : ''}`}
      style={{
        left: `${leftPx}px`,
        width: `${Math.max(2, widthPx)}px`,
      }}
    >
      {/* Draggable Start Boundary Line */}
      <div
        className="selection-edge-handle selection-edge-start"
        onMouseDown={onStartHandleMouseDown}
        title={`Selection start: ${formatTimecode(range.start, true)} (drag to adjust)`}
        role="slider"
        aria-label="Adjust selection start time"
        aria-valuenow={Number(range.start.toFixed(3))}
      >
        <span className="selection-edge-grip" />
        <span
          className="selection-edge-time mono"
          style={leftPx < 90 ? { left: 12, right: 'auto' } : undefined}
        >
          {formatTimecode(range.start, true)}
        </span>
      </div>

      {/* Draggable End Boundary Line */}
      <div
        className="selection-edge-handle selection-edge-end"
        onMouseDown={onEndHandleMouseDown}
        title={`Selection end: ${formatTimecode(range.end, true)} (drag to adjust)`}
        role="slider"
        aria-label="Adjust selection end time"
        aria-valuenow={Number(range.end.toFixed(3))}
      >
        <span className="selection-edge-grip" />
        <span className="selection-edge-time mono">{formatTimecode(range.end, true)}</span>
      </div>
    </div>
  );
};
