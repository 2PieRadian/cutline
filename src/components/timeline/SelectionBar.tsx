import React from 'react';
import { Repeat, Scissors, Slice, Trash2, X } from 'lucide-react';
import type { TimeRange } from '../../types/audio';
import { formatShortTime } from '../../utils/formatters';

interface SelectionBarProps {
  range: TimeRange;
  onKeepSelection: () => void;
  onExtractSelection: () => void;
  onDeleteSelection: () => void;
  onLoopSelection: () => void;
  onClear: () => void;
}

export const SelectionBar: React.FC<SelectionBarProps> = ({
  range,
  onKeepSelection,
  onExtractSelection,
  onDeleteSelection,
  onLoopSelection,
  onClear,
}) => {
  return (
    <div className="selection-floating-bar" role="toolbar" aria-label="Selection actions">
      <span className="selection-time-badge">
        {formatShortTime(range.start)} – {formatShortTime(range.end)} (
        {formatShortTime(range.end - range.start)})
      </span>
      <button type="button" className="btn btn-sm btn-primary btn-pill" onClick={onKeepSelection}>
        <Scissors size={14} />
        Keep Only This
      </button>
      <button type="button" className="btn btn-sm btn-secondary btn-pill" onClick={onExtractSelection}>
        <Slice size={14} />
        Extract Part
      </button>
      <button type="button" className="btn btn-sm btn-danger-ghost" onClick={onDeleteSelection}>
        <Trash2 size={14} />
        Cut Out
      </button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onLoopSelection}>
        <Repeat size={14} />
        Loop
      </button>
      <button type="button" className="icon-btn" aria-label="Clear selection" onClick={onClear}>
        <X size={15} />
      </button>
    </div>
  );
};
