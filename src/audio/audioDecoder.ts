import type { SourceAudioFile } from '../types/audio';
import { detectContainerInfo } from './containerParser';
import { parseMp3Frames } from './mp3Parser';
import { parseWavBuffer } from './wavParser';
import { buildWaveformOverview } from './waveformOverview';

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function stripExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx > 0 ? name.slice(0, idx) : name;
}

/**
 * Decode an uploaded audio File while preserving its native sample rate and bit depth.
 */
export async function decodeAudioFile(file: File): Promise<SourceAudioFile> {
  const rawBytes = await file.arrayBuffer();
  const extension = getFileExtension(file.name);
  const id = `src_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // 1. Native zero-resampling WAV parser path
  const nativeWav = parseWavBuffer(rawBytes);
  if (nativeWav) {
    return {
      id,
      name: stripExtension(file.name),
      extension: extension || 'wav',
      mimeType: file.type || 'audio/wav',
      fileSize: rawBytes.byteLength,
      rawBytes,
      sampleRate: nativeWav.sampleRate,
      numChannels: nativeWav.numChannels,
      bitDepth: nativeWav.bitDepth,
      isFloat: nativeWav.isFloat,
      codecLabel: nativeWav.isFloat ? 'WAV Float' : 'WAV PCM',
      isNativePcmWav: true,
      totalSamples: nativeWav.totalSamples,
      duration: nativeWav.totalSamples / nativeWav.sampleRate,
      channels: nativeWav.channels,
      overview: buildWaveformOverview(nativeWav.channels),
    };
  }

  // 2. Detect native sample rate & optional MP3 frame index before decoding
  const containerInfo = detectContainerInfo(rawBytes, extension);
  const mp3Index = parseMp3Frames(rawBytes) ?? undefined;
  const targetSampleRate = containerInfo.sampleRate;

  let decoded: AudioBuffer;
  const copyForDecode = rawBytes.slice(0);

  if (targetSampleRate && targetSampleRate >= 8000 && targetSampleRate <= 192000) {
    try {
      const offline = new OfflineAudioContext(
        Math.max(1, containerInfo.numChannels ?? 2),
        1,
        targetSampleRate
      );
      decoded = await offline.decodeAudioData(copyForDecode);
    } catch {
      const ctx = new AudioContext();
      try {
        decoded = await ctx.decodeAudioData(rawBytes.slice(0));
      } finally {
        await ctx.close();
      }
    }
  } else {
    const ctx = new AudioContext();
    try {
      decoded = await ctx.decodeAudioData(copyForDecode);
    } finally {
      await ctx.close();
    }
  }

  const numChannels = decoded.numberOfChannels;
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(new Float32Array(decoded.getChannelData(ch)));
  }

  const totalSamples = decoded.length;
  const sampleRate = decoded.sampleRate;

  return {
    id,
    name: stripExtension(file.name),
    extension: extension || 'audio',
    mimeType: file.type || 'audio/mpeg',
    fileSize: rawBytes.byteLength,
    rawBytes,
    sampleRate,
    numChannels,
    bitDepth: containerInfo.bitDepth ?? 24,
    isFloat: false,
    codecLabel: containerInfo.codecLabel,
    isNativePcmWav: false,
    totalSamples,
    duration: totalSamples / sampleRate,
    channels,
    overview: buildWaveformOverview(channels),
    mp3Index,
  };
}
