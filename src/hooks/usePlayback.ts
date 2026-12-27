import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import { TimelinePlaybackEngine, type MeterLevels } from '../audio/playbackEngine';
import type { AudioClip, SourceAudioFile, TimeRange } from '../types/audio';
import { getTimelineDuration } from '../utils/clipOperations';
import { clamp } from '../utils/formatters';

interface UsePlaybackParams {
  clipsRef: React.MutableRefObject<AudioClip[]>;
  sourcesRef: React.MutableRefObject<Record<string, SourceAudioFile>>;
  totalDuration: number;
  selectionRange: TimeRange | null;
}

export function usePlayback({
  clipsRef,
  sourcesRef,
  totalDuration,
  selectionRange,
}: UsePlaybackParams) {
  const [playheadTime, setPlayheadTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [masterVolume, setMasterVolume] = useState(0.9);
  const [meterLevels, setMeterLevels] = useState<MeterLevels>({ left: 0, right: 0 });

  const playheadRef = useRef(playheadTime);
  playheadRef.current = playheadTime;

  const engineRef = useRef<TimelinePlaybackEngine | null>(null);

  useEffect(() => {
    const engine = new TimelinePlaybackEngine(
      (time, levels) => {
        setPlayheadTime(time);
        setMeterLevels(levels);
      },
      () => {
        setIsPlaying(false);
        setMeterLevels({ left: 0, right: 0 });
      }
    );
    engine.setMasterVolume(0.9);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setLoop(loopEnabled, selectionRange);
  }, [loopEnabled, selectionRange]);

  useEffect(() => {
    engineRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    engineRef.current?.setMasterVolume(masterVolume);
  }, [masterVolume]);

  const stop = useCallback(() => {
    const pausedTime = engineRef.current?.stop();
    if (typeof pausedTime === 'number') {
      playheadRef.current = pausedTime;
      setPlayheadTime(pausedTime);
    }
    setIsPlaying(false);
    setMeterLevels({ left: 0, right: 0 });
  }, []);

  const playFrom = useCallback(
    async (time: number, customClips?: AudioClip[]) => {
      const targetClips = customClips ?? clipsRef.current;
      const dur = getTimelineDuration(targetClips);
      if (dur <= 0 || !engineRef.current) return;
      setIsPlaying(true);
      await engineRef.current.play(time, targetClips, sourcesRef.current, dur);
    },
    [clipsRef, sourcesRef]
  );

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      stop();
    } else {
      const startFrom =
        selectionRange &&
        (playheadRef.current < selectionRange.start || playheadRef.current >= selectionRange.end)
          ? selectionRange.start
          : playheadRef.current >= totalDuration - 0.02
            ? 0
            : playheadRef.current;
      void playFrom(startFrom);
    }
  }, [isPlaying, playFrom, selectionRange, stop, totalDuration]);

  const seek = useCallback(
    (time: number) => {
      const safe = Math.max(0, time);
      setPlayheadTime(safe);
      if (isPlaying) {
        void playFrom(safe);
      }
    },
    [isPlaying, playFrom]
  );

  const skipBy = useCallback(
    (delta: number) => {
      seek(clamp(playheadRef.current + delta, 0, Math.max(0, totalDuration)));
    },
    [seek, totalDuration]
  );

  const startLoopRange = useCallback(
    (range: TimeRange) => {
      setLoopEnabled(true);
      engineRef.current?.setLoop(true, range);
      void playFrom(range.start);
    },
    [playFrom]
  );

  const setClipVolume = useCallback((clipId: string, gain: number, muted: boolean) => {
    engineRef.current?.setClipVolume(clipId, gain, muted);
  }, []);

  return {
    playheadTime,
    playheadRef,
    isPlaying,
    loopEnabled,
    playbackRate,
    masterVolume,
    meterLevels,
    setPlayheadTime,
    setLoopEnabled,
    setPlaybackRate,
    setMasterVolume,
    stop,
    togglePlay,
    seek,
    skipBy,
    startLoopRange,
    setClipVolume,
  };
}
