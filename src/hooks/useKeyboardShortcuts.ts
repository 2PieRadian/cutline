import { useEffect } from 'react';
import type { TimeRange, ToolMode } from '../types/audio';

interface UseKeyboardShortcutsParams {
  hasAudio: boolean;
  selectionRange: TimeRange | null;
  totalDuration: number;
  isModalOpen: boolean;
  onEscape: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePlay: () => void;
  onSplit: () => void;
  onDuplicate: () => void;
  onDeleteClip: () => void;
  onDeleteSelection: () => void;
  onToolModeChange: (mode: ToolMode) => void;
  onToggleLoop: () => void;
  onJumpStart: () => void;
  onJumpEnd: () => void;
  onSkipBy: (seconds: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
}

export function useKeyboardShortcuts({
  hasAudio,
  selectionRange,
  isModalOpen,
  onEscape,
  onUndo,
  onRedo,
  onTogglePlay,
  onSplit,
  onDuplicate,
  onDeleteClip,
  onDeleteSelection,
  onToolModeChange,
  onToggleLoop,
  onJumpStart,
  onJumpEnd,
  onSkipBy,
  onZoomIn,
  onZoomOut,
  onZoomFit,
}: UseKeyboardShortcutsParams): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (e.key === 'Escape') {
        onEscape();
        return;
      }

      if (isTyping || isModalOpen) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        onRedo();
        return;
      }

      if (!hasAudio) return;

      if (e.code === 'Space') {
        e.preventDefault();
        onTogglePlay();
      } else if (key === 's' && !mod) {
        e.preventDefault();
        onSplit();
      } else if (key === 'd' && !mod) {
        e.preventDefault();
        onDuplicate();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selectionRange) onDeleteSelection();
        else onDeleteClip();
      } else if (key === 'v') {
        onToolModeChange('arrange');
      } else if (key === 'r') {
        onToolModeChange('range');
      } else if (key === 'l') {
        onToggleLoop();
      } else if (e.key === 'Home') {
        e.preventDefault();
        onJumpStart();
      } else if (e.key === 'End') {
        e.preventDefault();
        onJumpEnd();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onSkipBy(-5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onSkipBy(5);
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        onZoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        onZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        onZoomFit();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hasAudio,
    isModalOpen,
    onDeleteClip,
    onDeleteSelection,
    onDuplicate,
    onEscape,
    onJumpEnd,
    onJumpStart,
    onRedo,
    onSkipBy,
    onSplit,
    onToggleLoop,
    onTogglePlay,
    onToolModeChange,
    onUndo,
    onZoomFit,
    onZoomIn,
    onZoomOut,
    selectionRange,
  ]);
}
