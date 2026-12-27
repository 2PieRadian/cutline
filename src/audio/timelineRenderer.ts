import type { AudioClip, SourceAudioFile } from '../types/audio';

export interface ProjectAudioSpecs {
  sampleRate: number;
  numChannels: number;
  bitDepth: 16 | 24 | 32;
  isFloat: boolean;
}

export function getProjectAudioSpecs(
  clips: AudioClip[],
  sources: Record<string, SourceAudioFile>
): ProjectAudioSpecs {
  const usedSources = clips
    .map((c) => sources[c.sourceId])
    .filter((s): s is SourceAudioFile => Boolean(s));
  const list = usedSources.length > 0 ? usedSources : Object.values(sources);

  if (list.length === 0) {
    return { sampleRate: 48000, numChannels: 2, bitDepth: 24, isFloat: false };
  }

  let sampleRate = list[0].sampleRate;
  let numChannels = list[0].numChannels;
  let bitDepth: 16 | 24 | 32 = list[0].bitDepth;
  let isFloat = list[0].isFloat;

  for (const src of list) {
    if (src.sampleRate > sampleRate) sampleRate = src.sampleRate;
    if (src.numChannels > numChannels) numChannels = src.numChannels;
    if (src.bitDepth > bitDepth) bitDepth = src.bitDepth;
    if (src.isFloat) isFloat = true;
  }

  return { sampleRate, numChannels, bitDepth, isFloat };
}

export function measureClipPeak(clip: AudioClip, src: SourceAudioFile): number {
  const startIdx = Math.max(0, Math.floor(clip.sourceStart * src.sampleRate));
  const endIdx = Math.min(src.totalSamples, Math.ceil((clip.sourceStart + clip.duration) * src.sampleRate));
  let peak = 0;

  for (let ch = 0; ch < src.numChannels; ch++) {
    const data = src.channels[ch];
    for (let i = startIdx; i < endIdx; i++) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
  }
  return peak;
}

/**
 * Sample-accurate lossless timeline renderer.
 * Copies samples verbatim when sample rate matches and clip has unity gain with zero fades.
 */
export function renderClipsToChannels(
  clips: AudioClip[],
  sources: Record<string, SourceAudioFile>,
  targetSampleRate: number,
  targetChannels: number,
  windowStart: number,
  windowEnd: number
): Float32Array[] {
  const totalDuration = Math.max(0, windowEnd - windowStart);
  const totalSamples = Math.max(1, Math.round(totalDuration * targetSampleRate));
  const output: Float32Array[] = Array.from({ length: targetChannels }, () => new Float32Array(totalSamples));
  const writeCount = new Uint8Array(totalSamples);

  for (const clip of clips) {
    if (clip.muted || clip.duration <= 0) continue;
    const src = sources[clip.sourceId];
    if (!src) continue;

    const clipEnd = clip.startTime + clip.duration;
    const overlapStart = Math.max(windowStart, clip.startTime);
    const overlapEnd = Math.min(windowEnd, clipEnd);
    if (overlapEnd <= overlapStart) continue;

    const outStartSample = Math.max(0, Math.round((overlapStart - windowStart) * targetSampleRate));
    const outEndSample = Math.min(totalSamples, Math.round((overlapEnd - windowStart) * targetSampleRate));
    const clipStartSampleOnWindow = Math.round((clip.startTime - windowStart) * targetSampleRate);
    const clipTotalOutSamples = Math.max(1, Math.round(clip.duration * targetSampleRate));

    const fadeInSamples = Math.min(Math.round(clip.fadeIn * targetSampleRate), Math.floor(clipTotalOutSamples / 2));
    const fadeOutSamples = Math.min(Math.round(clip.fadeOut * targetSampleRate), Math.floor(clipTotalOutSamples / 2));

    const sameSampleRate = src.sampleRate === targetSampleRate;
    const isUnityNoFade = Math.abs(clip.gain - 1) < 1e-6 && fadeInSamples === 0 && fadeOutSamples === 0;
    const srcStartSample = Math.round(clip.sourceStart * src.sampleRate);
    const srcClipLength = Math.round(clip.duration * src.sampleRate);
    const ratio = src.sampleRate / targetSampleRate;

    for (let outIdx = outStartSample; outIdx < outEndSample; outIdx++) {
      const posInClip = outIdx - clipStartSampleOnWindow;
      if (posInClip < 0 || posInClip >= clipTotalOutSamples) continue;

      let envelope = clip.gain;
      if (!isUnityNoFade) {
        if (fadeInSamples > 0 && posInClip < fadeInSamples) {
          envelope *= 0.5 - 0.5 * Math.cos(Math.PI * (posInClip / fadeInSamples));
        }
        const remaining = clipTotalOutSamples - 1 - posInClip;
        if (fadeOutSamples > 0 && remaining < fadeOutSamples) {
          envelope *= 0.5 - 0.5 * Math.cos(Math.PI * (remaining / fadeOutSamples));
        }
      }

      const wasWritten = writeCount[outIdx] > 0;
      writeCount[outIdx] = Math.min(255, writeCount[outIdx] + 1);

      if (sameSampleRate) {
        const srcIdx = clip.reversed
          ? srcStartSample + srcClipLength - 1 - posInClip
          : srcStartSample + posInClip;
        if (srcIdx < 0 || srcIdx >= src.totalSamples) continue;

        for (let ch = 0; ch < targetChannels; ch++) {
          const srcCh = src.channels[ch < src.numChannels ? ch : src.numChannels - 1];
          const sample = isUnityNoFade ? srcCh[srcIdx] : srcCh[srcIdx] * envelope;
          output[ch][outIdx] = wasWritten ? output[ch][outIdx] + sample : sample;
        }
      } else {
        const floatPos = clip.reversed
          ? srcStartSample + srcClipLength - 1 - posInClip * ratio
          : srcStartSample + posInClip * ratio;
        const idx0 = Math.floor(floatPos);
        const idx1 = Math.min(src.totalSamples - 1, idx0 + 1);
        const frac = floatPos - idx0;
        if (idx0 < 0 || idx0 >= src.totalSamples) continue;

        for (let ch = 0; ch < targetChannels; ch++) {
          const srcCh = src.channels[ch < src.numChannels ? ch : src.numChannels - 1];
          const sample = (srcCh[idx0] + (srcCh[idx1] - srcCh[idx0]) * frac) * envelope;
          output[ch][outIdx] = wasWritten ? output[ch][outIdx] + sample : sample;
        }
      }
    }
  }

  return output;
}
