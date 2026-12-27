import { encodeWav } from './wavEncoder';

interface ChordSection {
  start: number;
  len: number;
  freqs: number[];
  amp: number;
  style: 'pad' | 'pluck' | 'outro';
}

const DEMO_SECTIONS: ChordSection[] = [
  { start: 0.0, len: 2.0, freqs: [261.63, 329.63, 392.0, 493.88], amp: 0.34, style: 'pad' },
  { start: 2.0, len: 2.0, freqs: [220.0, 261.63, 329.63, 392.0], amp: 0.32, style: 'pad' },
  { start: 4.0, len: 1.0, freqs: [349.23, 440.0, 523.25, 659.25], amp: 0.44, style: 'pluck' },
  { start: 5.0, len: 1.0, freqs: [392.0, 493.88, 587.33, 739.99], amp: 0.46, style: 'pluck' },
  { start: 6.0, len: 1.0, freqs: [329.63, 392.0, 493.88, 659.25], amp: 0.45, style: 'pluck' },
  { start: 7.0, len: 1.0, freqs: [293.66, 349.23, 440.0, 587.33], amp: 0.42, style: 'pluck' },
  { start: 8.0, len: 2.0, freqs: [261.63, 329.63, 392.0, 523.25], amp: 0.36, style: 'pad' },
  { start: 10.0, len: 2.0, freqs: [196.0, 261.63, 329.63, 392.0], amp: 0.28, style: 'outro' },
];

/**
 * Generates a 12-second 48 kHz 24-bit stereo WAV with three distinct musical sections
 * so users can immediately test splitting, clipping, and rearranging parts.
 */
export function createDemoAudioFile(): File {
  const sampleRate = 48000;
  const totalSamples = sampleRate * 12;
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  for (const chord of DEMO_SECTIONS) {
    const startIdx = Math.floor(chord.start * sampleRate);
    const lenSamples = Math.floor(chord.len * sampleRate);
    for (let i = 0; i < lenSamples && startIdx + i < totalSamples; i++) {
      const t = i / sampleRate;
      const attack = Math.min(1, t / (chord.style === 'pluck' ? 0.012 : 0.06));
      const decay =
        chord.style === 'pluck'
          ? Math.exp(-t * 3.4)
          : chord.style === 'outro'
            ? Math.exp(-t * 1.6) * Math.max(0, 1 - t / chord.len)
            : Math.exp(-t * 1.05);
      const env = attack * decay * chord.amp;

      let lVal = 0;
      let rVal = 0;

      for (let n = 0; n < chord.freqs.length; n++) {
        const f = chord.freqs[n];
        const voice =
          (Math.sin(2 * Math.PI * f * t) +
            0.28 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 2.5) +
            0.1 * Math.sin(2 * Math.PI * f * 3 * t) * Math.exp(-t * 4.0)) /
          chord.freqs.length;
        const pan = -0.35 + (n / Math.max(1, chord.freqs.length - 1)) * 0.7;
        lVal += voice * (0.5 - pan * 0.5);
        rVal += voice * (0.5 + pan * 0.5);
      }

      if (chord.style === 'pluck') {
        const beatT = t % 0.5;
        const kickEnv = Math.exp(-beatT * 18);
        const kickFreq = 58 + 70 * Math.exp(-beatT * 28);
        const kick = 0.24 * kickEnv * Math.sin(2 * Math.PI * kickFreq * beatT);
        lVal += kick;
        rVal += kick;
      }

      left[startIdx + i] += lVal * env * 1.4;
      right[startIdx + i] += rVal * env * 1.4;
    }
  }

  const blob = encodeWav([left, right], sampleRate, 24, false);
  return new File([blob], 'Studio Session Sketch (48kHz 24-bit).wav', { type: 'audio/wav' });
}
