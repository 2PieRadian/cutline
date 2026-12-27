import type {
  AudioClip,
  ExportOptions,
  ExportResult,
  SourceAudioFile,
  TimeRange,
} from '../types/audio';
import { canExportMp3DirectStream, spliceMp3Frames } from './mp3Parser';
import { getProjectAudioSpecs, renderClipsToChannels } from './timelineRenderer';
import { encodeWav } from './wavEncoder';

export async function exportProjectAudio(
  clips: AudioClip[],
  sources: Record<string, SourceAudioFile>,
  options: ExportOptions,
  selectedClipId: string | null,
  selectionRange: TimeRange | null
): Promise<ExportResult> {
  let targetClips = clips;
  let windowStart = 0;
  let windowEnd = clips.reduce((max, c) => Math.max(max, c.startTime + c.duration), 0);

  if (options.scope === 'selected-clip' && selectedClipId) {
    const clip = clips.find((c) => c.id === selectedClipId);
    if (!clip) throw new Error('Select a clip before exporting it.');
    targetClips = [clip];
    windowStart = clip.startTime;
    windowEnd = clip.startTime + clip.duration;
  } else if (options.scope === 'selected-range' && selectionRange) {
    windowStart = selectionRange.start;
    windowEnd = selectionRange.end;
  }

  if (windowEnd <= windowStart) {
    throw new Error('There is no audio in the selected export range.');
  }

  const baseName = options.fileName.trim() || 'cutline-export';

  if (options.format === 'mp3-stream') {
    const check = canExportMp3DirectStream(targetClips, sources, { start: windowStart, end: windowEnd });
    if (!check.eligible) {
      throw new Error(check.reason ?? 'Direct MP3 stream copy is unavailable for these edits.');
    }
    const spliced = spliceMp3Frames(targetClips, sources, windowStart, windowEnd);
    const fileName = baseName.toLowerCase().endsWith('.mp3') ? baseName : `${baseName}.mp3`;
    return {
      blob: spliced.blob,
      fileName,
      sampleRate: spliced.sampleRate,
      numChannels: spliced.numChannels,
      bitDepthLabel: 'Original MP3 frames',
      duration: spliced.duration,
      fileSize: spliced.blob.size,
      losslessMethod: 'Direct MP3 bitstream copy (zero re-encoding)',
    };
  }

  const specs = getProjectAudioSpecs(targetClips, sources);
  const channels = renderClipsToChannels(
    targetClips,
    sources,
    specs.sampleRate,
    specs.numChannels,
    windowStart,
    windowEnd
  );

  const bitDepth: 16 | 24 | 32 =
    options.format === 'wav-16' ? 16 : options.format === 'wav-32f' ? 32 : 24;
  const isFloat = options.format === 'wav-32f';
  const blob = encodeWav(channels, specs.sampleRate, bitDepth, isFloat);
  const fileName = baseName.toLowerCase().endsWith('.wav') ? baseName : `${baseName}.wav`;

  return {
    blob,
    fileName,
    sampleRate: specs.sampleRate,
    numChannels: specs.numChannels,
    bitDepthLabel: isFloat ? '32-bit IEEE Float PCM' : `${bitDepth}-bit Uncompressed PCM`,
    duration: windowEnd - windowStart,
    fileSize: blob.size,
    losslessMethod: 'Uncompressed WAV PCM (zero compression)',
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
