export function formatTimecode(seconds: number, includeMs = true): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (!includeMs) return `${mm}:${ss}`;
  const mmm = String(ms).padStart(3, '0');
  return `${mm}:${ss}.${mmm}`;
}

export function formatShortTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe < 60) {
    return safe >= 10 ? `${safe.toFixed(1)}s` : `${safe.toFixed(2)}s`;
  }
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatSampleRate(hz: number): string {
  if (hz % 1000 === 0) return `${hz / 1000} kHz`;
  return `${(hz / 1000).toFixed(1)} kHz`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatChannelLabel(numChannels: number): string {
  if (numChannels === 1) return 'Mono';
  if (numChannels === 2) return 'Stereo';
  return `${numChannels}-Channel`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function formatGainDb(gain: number): string {
  if (gain <= 0.0005) return '-∞ dB';
  const db = 20 * Math.log10(gain);
  if (Math.abs(db) < 0.05) return '0.0 dB';
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function parseTimeInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Support mm:ss.ms or plain seconds
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    if (parts.length !== 2) return null;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0) return null;
    return mins * 60 + secs;
  }

  const secs = Number(trimmed);
  if (!Number.isFinite(secs) || secs < 0) return null;
  return secs;
}
