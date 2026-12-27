/**
 * Uncompressed PCM / IEEE Float WAV Encoder.
 * Produces canonical RIFF/WAVE files with zero lossy compression.
 */
export function encodeWav(
  channels: Float32Array[],
  sampleRate: number,
  bitDepth: 16 | 24 | 32,
  isFloat: boolean
): Blob {
  const numChannels = channels.length;
  const totalSamples = channels[0]?.length ?? 0;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = totalSamples * blockAlign;
  const headerSize = 44;

  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM / IEEE Float fmt chunk length
  view.setUint16(20, isFloat && bitDepth === 32 ? 3 : 1, true); // 1 = PCM, 3 = IEEE Float
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);

  // data sub-chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = headerSize;

  if (bitDepth === 16) {
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const clamped = Math.max(-1, Math.min(1, channels[ch][i]));
        const intVal = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
        view.setInt16(offset, Math.max(-32768, Math.min(32767, intVal)), true);
        offset += 2;
      }
    }
  } else if (bitDepth === 24) {
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const clamped = Math.max(-1, Math.min(1, channels[ch][i]));
        const scaled = clamped < 0 ? Math.round(clamped * 8388608) : Math.round(clamped * 8388607);
        const intVal = Math.max(-8388608, Math.min(8388607, scaled));
        bytes[offset] = intVal & 0xff;
        bytes[offset + 1] = (intVal >> 8) & 0xff;
        bytes[offset + 2] = (intVal >> 16) & 0xff;
        offset += 3;
      }
    }
  } else if (bitDepth === 32 && isFloat) {
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        view.setFloat32(offset, channels[ch][i], true);
        offset += 4;
      }
    }
  } else {
    // 32-bit signed integer PCM
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const clamped = Math.max(-1, Math.min(1, channels[ch][i]));
        const scaled = clamped < 0 ? Math.round(clamped * 2147483648) : Math.round(clamped * 2147483647);
        view.setInt32(offset, Math.max(-2147483648, Math.min(2147483647, scaled)), true);
        offset += 4;
      }
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function estimateWavSizeBytes(
  durationSeconds: number,
  sampleRate: number,
  numChannels: number,
  bitDepth: 16 | 24 | 32
): number {
  const totalSamples = Math.ceil(durationSeconds * sampleRate);
  return 44 + totalSamples * numChannels * (bitDepth / 8);
}
