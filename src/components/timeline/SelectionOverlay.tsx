import React, { useEffect, useState } from 'react';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';
import type { TimeRange } from '../../types/audio';
import { formatTimecode } from '../../utils/formatters';
import { timeToPixel } from './canvasRenderer';

interface SelectionOverlayProps {
  range: TimeRange | null;
  pixelsPerSecond: number;
  isDraggingEdge: boolean;
  onStartHandleMouseDown: (e: React.MouseEvent, fixedEnd: number) => void;
  onEndHandleMouseDown: (e: React.MouseEvent, fixedStart: number) => void;
}

export const SelectionOverlay: React.FC<SelectionOverlayProps> = ({
  range,
  pixelsPerSecond,
  isDraggingEdge,
  onStartHandleMouseDown,
  onEndHandleMouseDown,
}) => {
  const [renderedRange, setRenderedRange] = useState<TimeRange | null>(range);
  const { shouldRender, isClosing } = useAnimatedVisibility(Boolean(range), 160);

  useEffect(() => {
    if (range) setRenderedRange(range);
  }, [range]);

  if (!shouldRender || !renderedRange) return null;

  const leftPx = timeToPixel(renderedRange.start, pixelsPerSecond);
  const widthPx = (renderedRange.end - renderedRange.start) * pixelsPerSecond;

  return (
    <div
      className={`selection-overlay ${isDraggingEdge ? 'is-dragging' : ''} ${
        isClosing ? 'is-closing' : ''
      }`}
      style={{
        left: `${leftPx}px`,
        width: `${Math.max(2, widthPx)}px`,
      }}
    >
      {/* Draggable Start Boundary Line */}
      <div
        className="selection-edge-handle selection-edge-start"
        onMouseDown={(e) => onStartHandleMouseDown(e, renderedRange.end)}
        title={`Selection start: ${formatTimecode(renderedRange.start, true)} (drag to adjust)`}
        role="slider"
        aria-label="Adjust selection start time"
        aria-valuenow={Number(renderedRange.start.toFixed(3))}
      >
        <span className="selection-edge-grip" />
        <span
          className="selection-edge-time mono"
          style={leftPx < 90 ? { left: 12, right: 'auto' } : undefined}
        >
          {formatTimecode(renderedRange.start, true)}
        </span>
      </div>

      {/* Draggable End Boundary Line */}
      <div
        className="selection-edge-handle selection-edge-end"
        onMouseDown={(e) => onEndHandleMouseDown(e, renderedRange.start)}
        title={`Selection end: ${formatTimecode(renderedRange.end, true)} (drag to adjust)`}
        role="slider"
        aria-label="Adjust selection end time"
        aria-valuenow={Number(renderedRange.end.toFixed(3))}
      >
        <span className="selection-edge-grip" />
        <span className="selection-edge-time mono">{formatTimecode(renderedRange.end, true)}</span>
      </div>
    </div>
  );
};
