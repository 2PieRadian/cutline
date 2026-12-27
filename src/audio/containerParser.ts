import { parseMp3Frames } from './mp3Parser';

export interface ContainerHeaderInfo {
  sampleRate?: number;
  numChannels?: number;
  bitDepth?: 16 | 24 | 32;
  codecLabel: string;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

export function parseFlacHeader(buffer: ArrayBuffer): ContainerHeaderInfo | null {
  if (buffer.byteLength < 42) return null;
  const view = new DataView(buffer);
  if (readAscii(view, 0, 4) !== 'fLaC') return null;

  const blockType = view.getUint8(4) & 0x7f;
  if (blockType !== 0) return { codecLabel: 'FLAC' };

  const b10 = view.getUint8(18);
  const b11 = view.getUint8(19);
  const b12 = view.getUint8(20);
  const b13 = view.getUint8(21);

  const sampleRate = (b10 << 12) | (b11 << 4) | ((b12 & 0xf0) >> 4);
  const numChannels = ((b12 & 0x0e) >> 1) + 1;
  const bitsPerSample = (((b12 & 0x01) << 4) | ((b13 & 0xf0) >> 4)) + 1;

  return {
    sampleRate: sampleRate >= 8000 ? sampleRate : undefined,
    numChannels,
    bitDepth: bitsPerSample <= 16 ? 16 : bitsPerSample <= 24 ? 24 : 32,
    codecLabel: 'FLAC',
  };
}

export function detectContainerInfo(buffer: ArrayBuffer, extension: string): ContainerHeaderInfo {
  const ext = extension.toLowerCase();
  const flac = parseFlacHeader(buffer);
  if (flac) return flac;

  const mp3 = parseMp3Frames(buffer);
  if (mp3) {
    return {
      sampleRate: mp3.sampleRate,
      numChannels: mp3.numChannels,
      bitDepth: 24,
      codecLabel: 'MP3',
    };
  }

  if (buffer.byteLength >= 48) {
    const view = new DataView(buffer);
    if (readAscii(view, 0, 4) === 'OggS') {
      const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 96));
      const str = String.fromCharCode(...bytes);
      if (str.includes('OpusHead')) {
        return { sampleRate: 48000, bitDepth: 24, codecLabel: 'OGG Opus' };
      }
      const vorbisIdx = str.indexOf('vorbis');
      if (vorbisIdx >= 0 && vorbisIdx + 16 < buffer.byteLength) {
        const sr = view.getUint32(vorbisIdx + 12, true);
        if (sr >= 8000 && sr <= 192000) {
          return { sampleRate: sr, bitDepth: 24, codecLabel: 'OGG Vorbis' };
        }
      }
      return { codecLabel: 'OGG' };
    }
  }

  const labelMap: Record<string, string> = {
    wav: 'WAV PCM',
    mp3: 'MP3',
    flac: 'FLAC',
    m4a: 'AAC / M4A',
    aac: 'AAC',
    ogg: 'OGG',
    opus: 'Opus',
    webm: 'WebM Audio',
    aiff: 'AIFF',
    aif: 'AIFF',
  };

  return {
    bitDepth: 24,
    codecLabel: labelMap[ext] ?? (ext ? ext.toUpperCase() : 'Audio'),
  };
}
