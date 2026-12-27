import type { WaveformOverview } from '../types/audio';

const OVERVIEW_BUCKETS_TARGET = 12000;

export function buildWaveformOverview(channels: Float32Array[]): WaveformOverview {
  const totalSamples = channels[0]?.length ?? 0;
  const samplesPerBucket = Math.max(16, Math.floor(totalSamples / OVERVIEW_BUCKETS_TARGET));
  const numBuckets = Math.max(1, Math.ceil(totalSamples / samplesPerBucket));

  const mins = new Float32Array(numBuckets);
  const maxs = new Float32Array(numBuckets);
  const rms = new Float32Array(numBuckets);
  const numChannels = channels.length;

  for (let b = 0; b < numBuckets; b++) {
    const start = b * samplesPerBucket;
    const end = Math.min(totalSamples, start + samplesPerBucket);
    let minVal = 1;
    let maxVal = -1;
    let sumSq = 0;
    let count = 0;

    for (let i = start; i < end; i++) {
      let mono = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        mono += channels[ch][i];
      }
      mono /= numChannels;
      if (mono < minVal) minVal = mono;
      if (mono > maxVal) maxVal = mono;
      sumSq += mono * mono;
      count++;
    }

    mins[b] = count > 0 ? minVal : 0;
    maxs[b] = count > 0 ? maxVal : 0;
    rms[b] = count > 0 ? Math.sqrt(sumSq / count) : 0;
  }

  return { samplesPerBucket, mins, maxs, rms };
}
