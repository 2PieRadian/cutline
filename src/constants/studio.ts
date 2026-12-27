import type { ClipColor } from '../types/audio';

export const MAX_HISTORY_STEPS = 60;
export const MIN_CLIP_DURATION = 0.05;
export const TIMELINE_LEFT_PADDING_PX = 20;

export const COLOR_CYCLE: ClipColor[] = ['cobalt', 'teal', 'ochre', 'plum', 'slate'];

export interface ClipPaletteEntry {
  label: string;
  bg: string;
  wave: string;
  rms: string;
  border: string;
  dot: string;
}

export const CLIP_PALETTE: Record<ClipColor, ClipPaletteEntry> = {
  cobalt: {
    label: 'Cobalt',
    bg: '#eef4ff',
    wave: '#3b82f6',
    rms: '#1d4ed8',
    border: '#a5c3fc',
    dot: '#2563eb',
  },
  teal: {
    label: 'Teal',
    bg: '#ebf7f5',
    wave: '#14b8a6',
    rms: '#0f766e',
    border: '#99d5ce',
    dot: '#0f766e',
  },
  ochre: {
    label: 'Amber',
    bg: '#fdf5ea',
    wave: '#d97706',
    rms: '#92400e',
    border: '#ecc898',
    dot: '#b45309',
  },
  plum: {
    label: 'Plum',
    bg: '#f4f0fe',
    wave: '#8b5cf6',
    rms: '#5b21b6',
    border: '#c9b5f7',
    dot: '#6d28d9',
  },
  slate: {
    label: 'Slate',
    bg: '#eff2f6',
    wave: '#64748b',
    rms: '#334155',
    border: '#bcc5d3',
    dot: '#334155',
  },
};

export const KEYBOARD_SHORTCUTS = [
  { key: 'Space', desc: 'Play or pause audio' },
  { key: 'S', desc: 'Split part at playhead' },
  { key: 'D', desc: 'Duplicate selected part' },
  { key: 'Delete', desc: 'Remove selected part' },
  { key: 'V', desc: 'Switch to Arrange Parts mode' },
  { key: 'R', desc: 'Switch to Select Range mode' },
  { key: 'L', desc: 'Toggle loop playback' },
  { key: 'Home', desc: 'Jump to beginning' },
  { key: '← / →', desc: 'Skip back or forward 5s' },
  { key: '+ / -', desc: 'Zoom timeline in or out' },
  { key: '0', desc: 'Fit entire project on screen' },
  { key: 'Ctrl + Z', desc: 'Undo last edit' },
  { key: 'Ctrl + Y', desc: 'Redo edit' },
  { key: 'Shift + Drag', desc: 'Highlight range in any mode' },
] as const;
