import React from 'react';
import { X } from 'lucide-react';
import { KEYBOARD_SHORTCUTS } from '../../constants/studio';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  const { shouldRender, isClosing } = useAnimatedVisibility(isOpen, 170);
  if (!shouldRender) return null;

  return (
    <div
      className={`modal-backdrop ${isClosing ? 'is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="shortcuts-modal-title" className="modal-title">
            Keyboard Shortcuts
          </h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="shortcut-grid">
            {KEYBOARD_SHORTCUTS.map((item) => (
              <div key={item.key} className="shortcut-row">
                <span className="shortcut-desc">{item.desc}</span>
                <span className="kbd-hint">{item.key}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-footer modal-footer-end">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
