import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { TimelinePlaybackEngine, type MeterLevels } from '../audio/playbackEngine';
import type { AudioClip, SourceAudioFile, TimeRange } from '../types/audio';
import { getPlaybackStructureSignature, getTimelineDuration } from '../utils/clipOperations';
import { clamp } from '../utils/formatters';

interface UsePlaybackParams {
  clips: AudioClip[];
  clipsRef: React.MutableRefObject<AudioClip[]>;
  sourcesRef: React.MutableRefObject<Record<string, SourceAudioFile>>;
  totalDuration: number;
  selectionRange: TimeRange | null;
}

export function usePlayback({
  clips,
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
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const structureSignature = useMemo(() => getPlaybackStructureSignature(clips), [clips]);
  const prevStructureSigRef = useRef(structureSignature);
  const prevClipIdsRef = useRef<Set<string>>(new Set(clips.map((c) => c.id)));
  const rescheduleTimerRef = useRef<number | null>(null);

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
    engineRef.current?.setMasterVolume(masterVolume);
  }, [masterVolume]);

  const stop = useCallback(() => {
    if (rescheduleTimerRef.current !== null) {
      window.clearTimeout(rescheduleTimerRef.current);
      rescheduleTimerRef.current = null;
    }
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
      if (dur <= 0 || !engineRef.current) {
        stop();
        return;
      }
      setIsPlaying(true);
      await engineRef.current.play(time, targetClips, sourcesRef.current, dur);
    },
    [clipsRef, sourcesRef, stop]
  );

  useEffect(() => {
    engineRef.current?.setPlaybackRate(playbackRate);
    if (isPlayingRef.current && engineRef.current) {
      const liveTime = engineRef.current.getCurrentTime();
      void playFrom(liveTime, clipsRef.current);
    }
  }, [clipsRef, playFrom, playbackRate]);

  // Keep live audio synchronized whenever clips are deleted, moved, reordered, trimmed, or reversed
  useEffect(() => {
    const prevSig = prevStructureSigRef.current;
    const prevIds = prevClipIdsRef.current;
    const nextIds = new Set(clips.map((c) => c.id));

    prevStructureSigRef.current = structureSignature;
    prevClipIdsRef.current = nextIds;

    if (prevSig === structureSignature || !isPlayingRef.current || !engineRef.current) {
      return;
    }

    const deletedAny = Array.from(prevIds).some((id) => !nextIds.has(id));
    const currentTime = engineRef.current.getCurrentTime();
    const newDuration = getTimelineDuration(clips);

    if (rescheduleTimerRef.current !== null) {
      window.clearTimeout(rescheduleTimerRef.current);
      rescheduleTimerRef.current = null;
    }

    // No audio left or playhead now sits past the end of the timeline -> stop immediately
    if (clips.length === 0 || newDuration <= 0.005 || currentTime >= newDuration - 0.005) {
      const stoppedAt = Math.min(currentTime, Math.max(0, newDuration));
      engineRef.current.stop();
      playheadRef.current = stoppedAt;
      setPlayheadTime(stoppedAt);
      setIsPlaying(false);
      setMeterLevels({ left: 0, right: 0 });
      return;
    }

    // Immediate reschedule on clip deletion; short 40ms debounce during continuous dragging
    if (deletedAny) {
      void playFrom(currentTime, clips);
    } else {
      rescheduleTimerRef.current = window.setTimeout(() => {
        rescheduleTimerRef.current = null;
        if (!isPlayingRef.current || !engineRef.current) return;
        const liveTime = engineRef.current.getCurrentTime();
        const latestClips = clipsRef.current;
        const latestDur = getTimelineDuration(latestClips);
        if (latestClips.length === 0 || liveTime >= latestDur - 0.005) {
          stop();
          return;
        }
        void playFrom(liveTime, latestClips);
      }, 40);
    }
  }, [clips, clipsRef, playFrom, stop, structureSignature]);

  useEffect(() => {
    return () => {
      if (rescheduleTimerRef.current !== null) {
        window.clearTimeout(rescheduleTimerRef.current);
      }
    };
  }, []);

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
