import type { AudioClip, SourceAudioFile, TimeRange } from '../types/audio';

export interface MeterLevels {
  left: number;
  right: number;
}

interface ScheduledNode {
  clipId: string;
  source: AudioBufferSourceNode;
  fadeGain: GainNode;
  volumeGain: GainNode;
}

export class TimelinePlaybackEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private meterBufL = new Float32Array(256);
  private meterBufR = new Float32Array(256);

  private activeNodes: ScheduledNode[] = [];
  private bufferCache = new Map<string, AudioBuffer>();

  private isPlaying = false;
  private playbackRate = 1;
  private masterVolume = 1;
  private startContextTime = 0;
  private startTimelineOffset = 0;
  private endTimelineTime = 0;
  private loopEnabled = false;
  private loopRange: TimeRange | null = null;

  private rafId: number | null = null;
  private onTimeUpdate: (time: number, levels: MeterLevels) => void;
  private onEnded: () => void;

  // Store latest clips & sources for seamless looping
  private lastClips: AudioClip[] = [];
  private lastSources: Record<string, SourceAudioFile> = {};

  constructor(
    onTimeUpdate: (time: number, levels: MeterLevels) => void,
    onEnded: () => void
  ) {
    this.onTimeUpdate = onTimeUpdate;
    this.onEnded = onEnded;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      const splitter = this.ctx.createChannelSplitter(2);
      this.analyserL = this.ctx.createAnalyser();
      this.analyserR = this.ctx.createAnalyser();
      this.analyserL.fftSize = 256;
      this.analyserR.fftSize = 256;

      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);
    }
    return this.ctx;
  }

  private getOrCreateAudioBuffer(src: SourceAudioFile, reversed: boolean): AudioBuffer {
    const key = `${src.id}_${reversed ? 'rev' : 'fwd'}`;
    const existing = this.bufferCache.get(key);
    if (existing) return existing;

    const ctx = this.ensureContext();
    const audioBuffer = ctx.createBuffer(src.numChannels, src.totalSamples, src.sampleRate);
    for (let ch = 0; ch < src.numChannels; ch++) {
      const dest = audioBuffer.getChannelData(ch);
      const sourceArr = src.channels[ch];
      if (!reversed) {
        dest.set(sourceArr);
      } else {
        const len = sourceArr.length;
        for (let i = 0; i < len; i++) {
          dest[i] = sourceArr[len - 1 - i];
        }
      }
    }

    this.bufferCache.set(key, audioBuffer);
    return audioBuffer;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1.5, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setLoop(enabled: boolean, range: TimeRange | null): void {
    this.loopEnabled = enabled;
    this.loopRange = range;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = rate;
  }

  /**
   * Adjusts an individual part's live volume or mute state immediately during playback
   * without restarting audio or disturbing its fade-in/fade-out envelope.
   */
  public setClipVolume(clipId: string, gain: number, muted: boolean): void {
    this.lastClips = this.lastClips.map((c) =>
      c.id === clipId ? { ...c, gain, muted } : c
    );
    if (!this.ctx || !this.isPlaying) return;

    const target = muted ? 0 : Math.max(0, Math.min(2, gain));
    for (const item of this.activeNodes) {
      if (item.clipId === clipId) {
        item.volumeGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
      }
    }
  }

  public async play(
    fromTime: number,
    clips: AudioClip[],
    sources: Record<string, SourceAudioFile>,
    totalDuration: number
  ): Promise<void> {
    this.stopNodesOnly();
    this.lastClips = clips;
    this.lastSources = sources;

    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const startBound = this.loopEnabled && this.loopRange ? this.loopRange.start : 0;
    const endBound =
      this.loopEnabled && this.loopRange ? this.loopRange.end : Math.max(0.05, totalDuration);

    let effectiveStart = fromTime;
    if (effectiveStart >= endBound - 0.01 || effectiveStart < startBound) {
      effectiveStart = startBound;
    }

    this.startTimelineOffset = effectiveStart;
    this.endTimelineTime = endBound;
    this.startContextTime = ctx.currentTime + 0.015;
    this.isPlaying = true;

    this.scheduleClipsFrom(effectiveStart, endBound, clips, sources, this.startContextTime);
    this.startTicker();
  }

  private scheduleClipsFrom(
    fromTime: number,
    endBound: number,
    clips: AudioClip[],
    sources: Record<string, SourceAudioFile>,
    baseContextTime: number
  ): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    for (const clip of clips) {
      if (clip.duration <= 0) continue;
      const src = sources[clip.sourceId];
      if (!src) continue;

      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= fromTime || clip.startTime >= endBound) continue;

      const playStartOnTimeline = Math.max(fromTime, clip.startTime);
      const playEndOnTimeline = Math.min(endBound, clipEnd);
      const playDuration = playEndOnTimeline - playStartOnTimeline;
      if (playDuration <= 0.002) continue;

      const offsetIntoClip = playStartOnTimeline - clip.startTime;
      const buffer = this.getOrCreateAudioBuffer(src, clip.reversed);

      // Compute exact buffer offset taking reversal into account
      const bufferOffset = clip.reversed
        ? Math.max(0, src.duration - (clip.sourceStart + clip.duration) + offsetIntoClip)
        : Math.max(0, clip.sourceStart + offsetIntoClip);

      const when = baseContextTime + (playStartOnTimeline - fromTime) / this.playbackRate;

      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = this.playbackRate;

      // Dedicated fade envelope node (0..1) so live volume adjustments never disrupt fades
      const fadeGain = ctx.createGain();
      const volumeGain = ctx.createGain();
      volumeGain.gain.setValueAtTime(clip.muted ? 0 : Math.max(0, clip.gain), when);

      const fadeInEnd = clip.startTime + clip.fadeIn;
      const fadeOutStart = clipEnd - clip.fadeOut;

      if (clip.fadeIn > 0.005 && playStartOnTimeline < fadeInEnd) {
        const progress = (playStartOnTimeline - clip.startTime) / clip.fadeIn;
        const fadeInEndCtx = baseContextTime + (fadeInEnd - fromTime) / this.playbackRate;
        fadeGain.gain.setValueAtTime(Math.max(0.0001, progress), when);
        fadeGain.gain.linearRampToValueAtTime(1, fadeInEndCtx);
      } else {
        fadeGain.gain.setValueAtTime(1, when);
      }

      if (clip.fadeOut > 0.005 && playEndOnTimeline > fadeOutStart) {
        const fadeOutStartTimeline = Math.max(playStartOnTimeline, fadeOutStart);
        const fadeOutStartCtx =
          baseContextTime + (fadeOutStartTimeline - fromTime) / this.playbackRate;
        const fadeOutEndCtx = baseContextTime + (playEndOnTimeline - fromTime) / this.playbackRate;

        const progressAtStart = (fadeOutStartTimeline - fadeOutStart) / clip.fadeOut;
        fadeGain.gain.setValueAtTime(Math.max(0.0001, 1 - progressAtStart), fadeOutStartCtx);
        fadeGain.gain.linearRampToValueAtTime(0.0001, fadeOutEndCtx);
      }

      node.connect(fadeGain);
      fadeGain.connect(volumeGain);
      volumeGain.connect(master);

      try {
        node.start(when, bufferOffset, playDuration);
        this.activeNodes.push({ clipId: clip.id, source: node, fadeGain, volumeGain });
      } catch {
        // Ignore out-of-range scheduling edge cases
      }
    }
  }

  private sampleMeters(): MeterLevels {
    if (!this.analyserL || !this.analyserR || !this.isPlaying) {
      return { left: 0, right: 0 };
    }
    this.analyserL.getFloatTimeDomainData(this.meterBufL);
    this.analyserR.getFloatTimeDomainData(this.meterBufR);

    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < this.meterBufL.length; i++) {
      const aL = Math.abs(this.meterBufL[i]);
      const aR = Math.abs(this.meterBufR[i]);
      if (aL > peakL) peakL = aL;
      if (aR > peakR) peakR = aR;
    }
    return { left: Math.min(1, peakL), right: Math.min(1, peakR) };
  }

  private startTicker(): void {
    this.stopTicker();
    const tick = () => {
      if (!this.isPlaying || !this.ctx) return;

      const elapsed = Math.max(0, this.ctx.currentTime - this.startContextTime) * this.playbackRate;
      const currentTime = this.startTimelineOffset + elapsed;
      const levels = this.sampleMeters();

      if (currentTime >= this.endTimelineTime) {
        if (this.loopEnabled) {
          const loopStart = this.loopRange ? this.loopRange.start : 0;
          void this.play(loopStart, this.lastClips, this.lastSources, this.endTimelineTime);
          return;
        }
        this.stop();
        this.onTimeUpdate(this.endTimelineTime, { left: 0, right: 0 });
        this.onEnded();
        return;
      }

      this.onTimeUpdate(currentTime, levels);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopTicker(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private stopNodesOnly(): void {
    this.stopTicker();
    for (const item of this.activeNodes) {
      try {
        item.source.stop(0);
        item.source.disconnect();
        item.fadeGain.disconnect();
        item.volumeGain.disconnect();
      } catch {
        // Already ended
      }
    }
    this.activeNodes = [];
  }

  public stop(): number {
    const pausedTime = this.getCurrentTime();
    this.isPlaying = false;
    this.startTimelineOffset = pausedTime;
    this.stopNodesOnly();
    this.onTimeUpdate(pausedTime, { left: 0, right: 0 });
    return pausedTime;
  }

  public getCurrentTime(): number {
    if (!this.isPlaying || !this.ctx) return this.startTimelineOffset;
    const elapsed = Math.max(0, this.ctx.currentTime - this.startContextTime) * this.playbackRate;
    return Math.min(this.endTimelineTime, this.startTimelineOffset + elapsed);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public clearSourceCache(sourceId: string): void {
    this.bufferCache.delete(`${sourceId}_fwd`);
    this.bufferCache.delete(`${sourceId}_rev`);
  }

  public dispose(): void {
    this.stop();
    this.bufferCache.clear();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}
