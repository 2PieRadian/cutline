import type { AudioClip, Mp3Frame, Mp3FrameIndex, SourceAudioFile, TimeRange } from '../types/audio';

const MPEG1_L3_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const MPEG2_L3_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];

const SAMPLE_RATES_BY_VERSION: Record<number, number[]> = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000],  // MPEG 2.5
};

function isXingOrVbriFrame(bytes: Uint8Array, offset: number, length: number): boolean {
  const end = Math.min(offset + length, bytes.length - 4);
  for (let i = offset + 4; i < Math.min(offset + 48, end); i++) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const d = bytes[i + 3];
    if (
      (a === 0x58 && b === 0x69 && c === 0x6e && d === 0x67) || // Xing
      (a === 0x49 && b === 0x6e && c === 0x66 && d === 0x6f) || // Info
      (a === 0x56 && b === 0x42 && c === 0x52 && d === 0x49)    // VBRI
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Parse MPEG Layer III (MP3) frames for native sample-rate detection
 * and true zero-re-encoding bitstream frame splicing.
 */
export function parseMp3Frames(buffer: ArrayBuffer): Mp3FrameIndex | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 16) return null;

  let offset = 0;

  // Skip ID3v2 tag if present
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    offset = 10 + tagSize;
  }

  // Exclude trailing ID3v1 tag if present
  let limit = bytes.length;
  if (
    bytes.length > 128 &&
    bytes[bytes.length - 128] === 0x54 &&
    bytes[bytes.length - 127] === 0x41 &&
    bytes[bytes.length - 126] === 0x47
  ) {
    limit = bytes.length - 128;
  }

  const frames: Mp3Frame[] = [];
  let detectedSampleRate = 0;
  let detectedChannelMode = 0;
  let detectedVersion = 3;
  let currentTime = 0;
  let skippedNonSync = 0;

  while (offset + 4 <= limit) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) {
      offset++;
      skippedNonSync++;
      if (frames.length === 0 && skippedNonSync > 8192) return null;
      continue;
    }

    const versionBits = (bytes[offset + 1] >> 3) & 0x03;
    const layerBits = (bytes[offset + 1] >> 1) & 0x03;
    const bitrateIdx = (bytes[offset + 2] >> 4) & 0x0f;
    const sampleRateIdx = (bytes[offset + 2] >> 2) & 0x03;
    const padding = (bytes[offset + 2] >> 1) & 0x01;
    const channelMode = (bytes[offset + 3] >> 6) & 0x03;

    if (
      versionBits === 1 ||
      layerBits !== 1 ||
      bitrateIdx === 0 ||
      bitrateIdx === 15 ||
      sampleRateIdx === 3
    ) {
      offset++;
      continue;
    }

    const sampleRate = SAMPLE_RATES_BY_VERSION[versionBits]?.[sampleRateIdx];
    const bitrateKbps = versionBits === 3 ? MPEG1_L3_BITRATES[bitrateIdx] : MPEG2_L3_BITRATES[bitrateIdx];
    if (!sampleRate || !bitrateKbps) {
      offset++;
      continue;
    }

    const samplesPerFrame = versionBits === 3 ? 1152 : 576;
    const coeff = versionBits === 3 ? 144 : 72;
    const frameLength = Math.floor((coeff * bitrateKbps * 1000) / sampleRate) + padding;

    if (frameLength < 24 || offset + frameLength > limit) break;

    if (frames.length === 0 && isXingOrVbriFrame(bytes, offset, frameLength)) {
      detectedSampleRate = sampleRate;
      detectedChannelMode = channelMode;
      detectedVersion = versionBits;
      offset += frameLength;
      continue;
    }

    if (detectedSampleRate === 0) {
      detectedSampleRate = sampleRate;
      detectedChannelMode = channelMode;
      detectedVersion = versionBits;
    }

    const frameDuration = samplesPerFrame / sampleRate;
    frames.push({
      byteOffset: offset,
      byteLength: frameLength,
      startTime: currentTime,
      duration: frameDuration,
    });

    currentTime += frameDuration;
    offset += frameLength;
  }

  if (frames.length < 4 || detectedSampleRate === 0) return null;

  return {
    frames,
    sampleRate: detectedSampleRate,
    numChannels: detectedChannelMode === 3 ? 1 : 2,
    channelMode: detectedChannelMode,
    mpegVersion: detectedVersion,
    totalDuration: currentTime,
  };
}

export function canExportMp3DirectStream(
  clips: AudioClip[],
  sources: Record<string, SourceAudioFile>,
  scopeRange?: TimeRange | null
): { eligible: boolean; reason?: string } {
  const activeClips = clips.filter((c) => !c.muted && c.duration > 0.001);
  if (activeClips.length === 0) {
    return { eligible: false, reason: 'No active clips to export.' };
  }

  const sorted = [...activeClips].sort((a, b) => a.startTime - b.startTime);
  let refSampleRate = 0;
  let refChannelMode = -1;
  let refVersion = -1;

  for (let i = 0; i < sorted.length; i++) {
    const clip = sorted[i];
    const src = sources[clip.sourceId];
    if (!src?.mp3Index) {
      return { eligible: false, reason: 'Direct MP3 copy requires MP3 source files.' };
    }
    if (Math.abs(clip.gain - 1) > 0.001) {
      return { eligible: false, reason: 'Volume was adjusted; use Uncompressed WAV to keep exact quality.' };
    }
    if (clip.fadeIn > 0.001 || clip.fadeOut > 0.001) {
      return { eligible: false, reason: 'Fades are applied; use Uncompressed WAV for lossless export.' };
    }
    if (clip.reversed) {
      return { eligible: false, reason: 'Clip is reversed; use Uncompressed WAV for lossless export.' };
    }

    if (refSampleRate === 0) {
      refSampleRate = src.mp3Index.sampleRate;
      refChannelMode = src.mp3Index.channelMode;
      refVersion = src.mp3Index.mpegVersion;
    } else if (
      src.mp3Index.sampleRate !== refSampleRate ||
      src.mp3Index.channelMode !== refChannelMode ||
      src.mp3Index.mpegVersion !== refVersion
    ) {
      return { eligible: false, reason: 'Mixed MP3 formats; use Uncompressed WAV to preserve quality.' };
    }

    if (i > 0) {
      const prev = sorted[i - 1];
      const prevEnd = prev.startTime + prev.duration;
      if (clip.startTime < prevEnd - 0.005) {
        return { eligible: false, reason: 'Overlapping clips require mixing to Uncompressed WAV.' };
      }
      if (clip.startTime > prevEnd + 0.05) {
        return { eligible: false, reason: 'Silent gaps between clips require Uncompressed WAV.' };
      }
    }
  }

  if (scopeRange && scopeRange.end <= scopeRange.start) {
    return { eligible: false, reason: 'Invalid export range.' };
  }

  return { eligible: true };
}

export function spliceMp3Frames(
  clips: AudioClip[],
  sources: Record<string, SourceAudioFile>,
  windowStart: number,
  windowEnd: number
): { blob: Blob; duration: number; sampleRate: number; numChannels: number } {
  const sorted = clips
    .filter((c) => !c.muted && c.duration > 0)
    .sort((a, b) => a.startTime - b.startTime);

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let totalDuration = 0;
  let sampleRate = 44100;
  let numChannels = 2;

  for (const clip of sorted) {
    const src = sources[clip.sourceId];
    if (!src?.mp3Index) continue;

    sampleRate = src.mp3Index.sampleRate;
    numChannels = src.mp3Index.numChannels;

    const overlapStart = Math.max(windowStart, clip.startTime);
    const overlapEnd = Math.min(windowEnd, clip.startTime + clip.duration);
    if (overlapEnd <= overlapStart) continue;

    const srcFrom = clip.sourceStart + (overlapStart - clip.startTime);
    const srcTo = clip.sourceStart + (overlapEnd - clip.startTime);
    const rawView = new Uint8Array(src.rawBytes);

    for (const frame of src.mp3Index.frames) {
      const frameMid = frame.startTime + frame.duration * 0.5;
      if (frameMid >= srcFrom && frameMid <= srcTo) {
        chunks.push(rawView.subarray(frame.byteOffset, frame.byteOffset + frame.byteLength));
        totalBytes += frame.byteLength;
        totalDuration += frame.duration;
      }
    }
  }

  const out = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }

  return {
    blob: new Blob([out], { type: 'audio/mpeg' }),
    duration: totalDuration,
    sampleRate,
    numChannels,
  };
}
