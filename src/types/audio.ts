export type ClipColor = 'cobalt' | 'teal' | 'ochre' | 'plum' | 'slate';

export interface Mp3Frame {
  byteOffset: number;
  byteLength: number;
  startTime: number;
  duration: number;
}

export interface Mp3FrameIndex {
  frames: Mp3Frame[];
  sampleRate: number;
  numChannels: number;
  channelMode: number;
  mpegVersion: number;
  totalDuration: number;
}

export interface WaveformOverview {
  /** Number of source samples represented by each bucket */
  samplesPerBucket: number;
  /** Min value per bucket (-1..1) */
  mins: Float32Array;
  /** Max value per bucket (-1..1) */
  maxs: Float32Array;
  /** RMS energy per bucket (0..1) */
  rms: Float32Array;
}

export interface SourceAudioFile {
  id: string;
  name: string;
  extension: string;
  mimeType: string;
  fileSize: number;
  rawBytes: ArrayBuffer;
  sampleRate: number;
  numChannels: number;
  bitDepth: 16 | 24 | 32;
  isFloat: boolean;
  codecLabel: string;
  isNativePcmWav: boolean;
  totalSamples: number;
  duration: number;
  channels: Float32Array[];
  overview: WaveformOverview;
  mp3Index?: Mp3FrameIndex;
}

export interface AudioClip {
  id: string;
  sourceId: string;
  name: string;
  /** Position on the timeline in seconds */
  startTime: number;
  /** Offset into the source audio in seconds */
  sourceStart: number;
  /** Duration of this clip on the timeline in seconds */
  duration: number;
  /** Linear volume multiplier (1.0 = original 100%) */
  gain: number;
  /** Fade-in duration in seconds */
  fadeIn: number;
  /** Fade-out duration in seconds */
  fadeOut: number;
  muted: boolean;
  reversed: boolean;
  color: ClipColor;
  /** Visual track row index (0 = Track 1, 1 = Track 2, etc.) */
  lane?: number;
}

export interface TimeRange {
  start: number;
  end: number;
}

export type ToolMode = 'arrange' | 'range';

export type ExportFormat = 'wav-16' | 'wav-24' | 'wav-32f' | 'mp3-stream';

export type ExportScope = 'timeline' | 'selected-clip' | 'selected-range';

export interface ExportOptions {
  format: ExportFormat;
  scope: ExportScope;
  fileName: string;
}

export interface ExportResult {
  blob: Blob;
  fileName: string;
  sampleRate: number;
  numChannels: number;
  bitDepthLabel: string;
  duration: number;
  fileSize: number;
  losslessMethod: string;
}
