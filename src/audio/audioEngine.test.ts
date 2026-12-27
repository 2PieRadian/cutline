import { describe, expect, it } from 'vitest';
import { exportProjectAudio } from './exporter';
import { canExportMp3DirectStream, parseMp3Frames } from './mp3Parser';
import { measureClipPeak, renderClipsToChannels } from './timelineRenderer';
import { encodeWav } from './wavEncoder';
import { parseWavBuffer } from './wavParser';
import { buildWaveformOverview } from './waveformOverview';
import {
  closeClipGaps,
  deleteRangeOnClips,
  keepRangeOnClips,
  reorderClipsInSequence,
  splitClipAtTime,
} from '../utils/clipOperations';
import type { AudioClip, SourceAudioFile } from '../types/audio';

function makeSyntheticMp3Buffer(frameCount: number): ArrayBuffer {
  const frameLen = 417;
  const bytes = new Uint8Array(frameCount * frameLen);
  for (let f = 0; f < frameCount; f++) {
    const off = f * frameLen;
    bytes[off] = 0xff;
    bytes[off + 1] = 0xfb;
    bytes[off + 2] = 0x90;
    bytes[off + 3] = 0x00;
    bytes[off + 10] = f & 0xff;
  }
  return bytes.buffer;
}

describe('Lossless Audio Modules & Clip Operations', () => {
  it('round-trips 16-bit PCM WAV with exact sample fidelity at native 44.1 kHz', async () => {
    const sampleRate = 44100;
    const len = 256;
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      left[i] = Math.round(Math.sin((i / len) * Math.PI * 4) * 32767) / 32767;
      right[i] = Math.round(Math.cos((i / len) * Math.PI * 2) * 32767) / 32767;
    }

    const blob = encodeWav([left, right], sampleRate, 16, false);
    const parsed = parseWavBuffer(await blob.arrayBuffer());

    expect(parsed).not.toBeNull();
    expect(parsed!.sampleRate).toBe(44100);
    expect(parsed!.numChannels).toBe(2);
    expect(parsed!.bitDepth).toBe(16);
    expect(parsed!.totalSamples).toBe(len);
    for (let i = 0; i < len; i++) {
      expect(parsed!.channels[0][i]).toBeCloseTo(left[i], 4);
      expect(parsed!.channels[1][i]).toBeCloseTo(right[i], 4);
    }
  });

  it('round-trips 24-bit PCM WAV at 96 kHz without resampling', async () => {
    const sampleRate = 96000;
    const len = 128;
    const mono = new Float32Array(len);
    for (let i = 0; i < len; i++) mono[i] = ((i - 64) / 64) * 0.85;

    const blob = encodeWav([mono], sampleRate, 24, false);
    const parsed = parseWavBuffer(await blob.arrayBuffer());

    expect(parsed!.sampleRate).toBe(96000);
    expect(parsed!.bitDepth).toBe(24);
    for (let i = 0; i < len; i++) expect(parsed!.channels[0][i]).toBeCloseTo(mono[i], 6);
  });

  it('round-trips 32-bit IEEE Float WAV with exact float equality', async () => {
    const left = new Float32Array([0, 0.12345679, -0.9876543, 0.5]);
    const blob = encodeWav([left], 48000, 32, true);
    const parsed = parseWavBuffer(await blob.arrayBuffer());

    expect(parsed!.bitDepth).toBe(32);
    expect(parsed!.isFloat).toBe(true);
    for (let i = 0; i < left.length; i++) expect(parsed!.channels[0][i]).toBe(left[i]);
  });

  it('splits, reorders, keeps, and cuts ranges cleanly via clipOperations', () => {
    const base: AudioClip[] = [
      {
        id: 'c1',
        sourceId: 'src1',
        name: 'Track',
        startTime: 0,
        sourceStart: 0,
        duration: 10,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'cobalt',
      },
    ];

    const split = splitClipAtTime(base, 4, 'c1');
    expect(split).not.toBeNull();
    expect(split!.clips).toHaveLength(2);
    expect(split!.clips[0].duration).toBe(4);
    expect(split!.clips[1].duration).toBe(6);

    const reordered = reorderClipsInSequence(split!.clips, 1, 0);
    expect(reordered!.clips[0].duration).toBe(6);
    expect(reordered!.clips[0].startTime).toBe(0);
    expect(reordered!.clips[1].startTime).toBe(6);

    const trimmed = keepRangeOnClips(base, { start: 2, end: 7 });
    expect(trimmed).toHaveLength(1);
    expect(trimmed[0].startTime).toBe(0);
    expect(trimmed[0].sourceStart).toBe(2);
    expect(trimmed[0].duration).toBe(5);

    const cutOut = deleteRangeOnClips(base, { start: 3, end: 5 });
    expect(cutOut).toHaveLength(2);
    expect(cutOut[0].duration).toBe(3);
    expect(cutOut[1].startTime).toBe(3);
    expect(cutOut[1].duration).toBe(5);

    const packed = closeClipGaps([
      { ...base[0], id: 'a', startTime: 2, duration: 2 },
      { ...base[0], id: 'b', startTime: 8, duration: 3 },
    ]);
    expect(packed[0].startTime).toBe(0);
    expect(packed[1].startTime).toBe(2);
  });

  it('renders arranged clips with unity copy and smooth fades', () => {
    const sampleRate = 1000;
    const ch0 = new Float32Array(2000);
    for (let i = 0; i < 1000; i++) ch0[i] = 0.25;
    for (let i = 1000; i < 2000; i++) ch0[i] = 0.75;

    const src: SourceAudioFile = {
      id: 'src1',
      name: 'test',
      extension: 'wav',
      mimeType: 'audio/wav',
      fileSize: 8044,
      rawBytes: new ArrayBuffer(0),
      sampleRate,
      numChannels: 1,
      bitDepth: 32,
      isFloat: true,
      codecLabel: 'WAV Float',
      isNativePcmWav: true,
      totalSamples: 2000,
      duration: 2.0,
      channels: [ch0],
      overview: buildWaveformOverview([ch0]),
    };

    const clips: AudioClip[] = [
      {
        id: 'c2',
        sourceId: 'src1',
        name: 'Part B',
        startTime: 0,
        sourceStart: 1.0,
        duration: 1.0,
        gain: 1,
        fadeIn: 0.2,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'cobalt',
      },
      {
        id: 'c1',
        sourceId: 'src1',
        name: 'Part A',
        startTime: 1.0,
        sourceStart: 0.0,
        duration: 1.0,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'teal',
      },
    ];

    const rendered = renderClipsToChannels(clips, { src1: src }, sampleRate, 1, 0, 2.0);
    expect(rendered[0][0]).toBeCloseTo(0, 5);
    expect(rendered[0][100]).toBeCloseTo(0.375, 2);
    expect(rendered[0][300]).toBe(0.75);
    expect(rendered[0][1500]).toBe(0.25);
    expect(measureClipPeak(clips[0], src)).toBe(0.75);
  });

  it('splices rearranged MP3 frames directly with zero re-encoding', async () => {
    const rawBytes = makeSyntheticMp3Buffer(20);
    const mp3Index = parseMp3Frames(rawBytes)!;
    const halfDur = mp3Index.totalDuration / 2;
    const dummy = new Float32Array(Math.round(mp3Index.totalDuration * 44100));

    const src: SourceAudioFile = {
      id: 'mp3_1',
      name: 'song',
      extension: 'mp3',
      mimeType: 'audio/mpeg',
      fileSize: rawBytes.byteLength,
      rawBytes,
      sampleRate: 44100,
      numChannels: 2,
      bitDepth: 24,
      isFloat: false,
      codecLabel: 'MP3',
      isNativePcmWav: false,
      totalSamples: dummy.length,
      duration: mp3Index.totalDuration,
      channels: [dummy, dummy],
      overview: buildWaveformOverview([dummy, dummy]),
      mp3Index,
    };

    const clips: AudioClip[] = [
      {
        id: 'm2',
        sourceId: 'mp3_1',
        name: 'Second Half',
        startTime: 0,
        sourceStart: halfDur,
        duration: halfDur,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'cobalt',
      },
      {
        id: 'm1',
        sourceId: 'mp3_1',
        name: 'First Half',
        startTime: halfDur,
        sourceStart: 0,
        duration: halfDur,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'teal',
      },
    ];

    expect(canExportMp3DirectStream(clips, { mp3_1: src }).eligible).toBe(true);

    const exported = await exportProjectAudio(
      clips,
      { mp3_1: src },
      { format: 'mp3-stream', scope: 'timeline', fileName: 'rearranged' },
      null,
      null
    );

    const outBytes = new Uint8Array(await exported.blob.arrayBuffer());
    expect(outBytes.length).toBe(20 * 417);
    expect(outBytes[10]).toBe(10);
    expect(outBytes[10 * 417 + 10]).toBe(0);
  });
});
