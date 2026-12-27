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
  getPlaybackStructureSignature,
  keepRangeOnClips,
  reorderClipsInSequence,
  splitClipAtTime,
} from '../utils/clipOperations';
import { computeClipLanes } from '../utils/laneLayout';
import { TimelinePlaybackEngine } from './playbackEngine';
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

  it('stacks overlapping clips into separate track lanes without UI overlap', () => {
    const mk = (id: string, startTime: number, duration: number, lane = 0): AudioClip => ({
      id,
      sourceId: 'src1',
      name: id,
      startTime,
      sourceStart: 0,
      duration,
      gain: 1,
      fadeIn: 0,
      fadeOut: 0,
      muted: false,
      reversed: false,
      color: 'cobalt',
      lane,
    });

    // Two overlapping clips: dragged clip 'b' must drop to lane 1 while stationary 'a' stays on lane 0
    const two = computeClipLanes([mk('a', 0, 5, 0), mk('b', 2, 4, 0)], 'b');
    expect(two.laneCount).toBe(2);
    expect(two.laneById.get('a')).toBe(0);
    expect(two.laneById.get('b')).toBe(1);

    // Three mutually overlapping clips stack onto lanes 0, 1, 2
    const three = computeClipLanes([mk('a', 0, 6, 0), mk('b', 1, 5, 0), mk('c', 2, 4, 0)], 'c');
    expect(three.laneCount).toBe(3);
    expect(three.laneById.get('a')).toBe(0);
    expect(three.laneById.get('b')).toBe(1);
    expect(three.laneById.get('c')).toBe(2);

    // Non-overlapping clip 'd' shares lane 0 cleanly
    const withNonOverlap = computeClipLanes([mk('a', 0, 4, 0), mk('d', 4, 3, 0)], 'd');
    expect(withNonOverlap.laneCount).toBe(1);
    expect(withNonOverlap.laneById.get('a')).toBe(0);
    expect(withNonOverlap.laneById.get('d')).toBe(0);
  });

  it('pauses at the exact current playback time without jumping back to start offset', () => {
    let reportedTime = -1;
    const engine = new TimelinePlaybackEngine(
      (t) => {
        reportedTime = t;
      },
      () => {}
    );

    // Simulate active playback 3.45s into a track that started from 1.0s
    const fakeCtx = { currentTime: 13.45 } as unknown as AudioContext;
    const internal = engine as unknown as {
      ctx: AudioContext;
      isPlaying: boolean;
      startContextTime: number;
      startTimelineOffset: number;
      endTimelineTime: number;
      playbackRate: number;
    };
    internal.ctx = fakeCtx;
    internal.isPlaying = true;
    internal.startContextTime = 10.0;
    internal.startTimelineOffset = 1.0;
    internal.endTimelineTime = 12.0;
    internal.playbackRate = 1;

    const pausedAt = engine.stop();
    expect(pausedAt).toBeCloseTo(4.45, 5);
    expect(reportedTime).toBeCloseTo(4.45, 5);
    expect(engine.getCurrentTime()).toBeCloseTo(4.45, 5);
  });

  it('detects structural timeline changes (delete/move) while ignoring live volume/name edits', () => {
    const base: AudioClip[] = [
      {
        id: 'a',
        sourceId: 's1',
        name: 'First',
        startTime: 0,
        sourceStart: 0,
        duration: 4,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'cobalt',
      },
      {
        id: 'b',
        sourceId: 's2',
        name: 'Second',
        startTime: 4,
        sourceStart: 0,
        duration: 4,
        gain: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        reversed: false,
        color: 'teal',
      },
    ];

    const sigInitial = getPlaybackStructureSignature(base);
    // Changing name, color, or volume should NOT alter structural signature
    const sigNonStructural = getPlaybackStructureSignature([
      { ...base[0], name: 'Renamed', color: 'plum', gain: 0.5, muted: true },
      base[1],
    ]);
    expect(sigNonStructural).toBe(sigInitial);

    // Moving first clip after second clip MUST change signature
    const sigMoved = getPlaybackStructureSignature([
      { ...base[0], startTime: 8 },
      base[1],
    ]);
    expect(sigMoved).not.toBe(sigInitial);

    // Deleting a clip MUST change signature
    const sigDeleted = getPlaybackStructureSignature([base[1]]);
    expect(sigDeleted).not.toBe(sigInitial);
  });
});
