export interface ParsedWavResult {
  sampleRate: number;
  numChannels: number;
  bitDepth: 16 | 24 | 32;
  isFloat: boolean;
  totalSamples: number;
  channels: Float32Array[];
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

/**
 * Native zero-resampling WAV (RIFF PCM / IEEE Float) parser.
 * Preserves exact sample rate, bit depth, and channel layout without AudioContext resampling.
 */
export function parseWavBuffer(buffer: ArrayBuffer): ParsedWavResult | null {
  if (buffer.byteLength < 44) return null;
  const view = new DataView(buffer);

  if (readAscii(view, 0, 4) !== 'RIFF' || readAscii(view, 8, 4) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;

    if (chunkId === 'fmt ') {
      if (chunkDataStart + 16 > buffer.byteLength) return null;
      audioFormat = view.getUint16(chunkDataStart, true);
      numChannels = view.getUint16(chunkDataStart + 2, true);
      sampleRate = view.getUint32(chunkDataStart + 4, true);
      bitsPerSample = view.getUint16(chunkDataStart + 14, true);

      if (audioFormat === 0xfffe && chunkSize >= 40 && chunkDataStart + 40 <= buffer.byteLength) {
        audioFormat = view.getUint16(chunkDataStart + 24, true);
      }
    } else if (chunkId === 'data') {
      dataOffset = chunkDataStart;
      dataSize = Math.min(chunkSize, buffer.byteLength - chunkDataStart);
      break;
    }

    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if ((audioFormat !== 1 && audioFormat !== 3) || dataOffset < 0 || numChannels < 1 || sampleRate < 1000) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  if (![1, 2, 3, 4, 8].includes(bytesPerSample)) return null;

  const frameSize = bytesPerSample * numChannels;
  const totalSamples = Math.floor(dataSize / frameSize);
  if (totalSamples <= 0) return null;

  const channels: Float32Array[] = Array.from({ length: numChannels }, () => new Float32Array(totalSamples));
  const bytes = new Uint8Array(buffer);

  if (audioFormat === 1 && bitsPerSample === 16) {
    let pos = dataOffset;
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = view.getInt16(pos, true);
        channels[ch][i] = sample < 0 ? sample / 32768 : sample / 32767;
        pos += 2;
      }
    }
  } else if (audioFormat === 1 && bitsPerSample === 24) {
    let pos = dataOffset;
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        let val = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
        if (val & 0x800000) val |= ~0xffffff;
        channels[ch][i] = val < 0 ? val / 8388608 : val / 8388607;
        pos += 3;
      }
    }
  } else if (audioFormat === 1 && bitsPerSample === 32) {
    let pos = dataOffset;
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = view.getInt32(pos, true);
        channels[ch][i] = sample < 0 ? sample / 2147483648 : sample / 2147483647;
        pos += 4;
      }
    }
  } else if (audioFormat === 1 && bitsPerSample === 8) {
    let pos = dataOffset;
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        channels[ch][i] = (bytes[pos] - 128) / 128;
        pos += 1;
      }
    }
  } else if (audioFormat === 3 && bitsPerSample === 32) {
    let pos = dataOffset;
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        channels[ch][i] = view.getFloat32(pos, true);
        pos += 4;
      }
    }
  } else if (audioFormat === 3 && bitsPerSample === 64) {
    let pos = dataOffset;
    for (let i = 0; i < totalSamples; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        channels[ch][i] = view.getFloat64(pos, true);
        pos += 8;
      }
    }
  } else {
    return null;
  }

  return {
    sampleRate,
    numChannels,
    bitDepth: bitsPerSample <= 16 ? 16 : bitsPerSample <= 24 ? 24 : 32,
    isFloat: audioFormat === 3,
    totalSamples,
    channels,
  };
}
