import { useCallback, useRef, useState } from 'react';
import { MAX_HISTORY_STEPS } from '../constants/studio';
import type { AudioClip } from '../types/audio';
import { cloneClips } from '../utils/clipOperations';

export function useClipHistory() {
  const [clips, setClips] = useState<AudioClip[]>([]);
  const [past, setPast] = useState<AudioClip[][]>([]);
  const [future, setFuture] = useState<AudioClip[][]>([]);

  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  const preDragSnapshotRef = useRef<AudioClip[] | null>(null);

  const resetClips = useCallback((initialClips: AudioClip[]) => {
    preDragSnapshotRef.current = null;
    setClips(initialClips);
    setPast([]);
    setFuture([]);
  }, []);

  const commitClips = useCallback((nextClips: AudioClip[]) => {
    preDragSnapshotRef.current = null;
    setPast((prev) => [...prev.slice(-(MAX_HISTORY_STEPS - 1)), cloneClips(clipsRef.current)]);
    setFuture([]);
    setClips(nextClips);
  }, []);

  const updateClip = useCallback(
    (clipId: string, updater: (clip: AudioClip) => AudioClip, commitHistory = true) => {
      if (!commitHistory && !preDragSnapshotRef.current) {
        preDragSnapshotRef.current = cloneClips(clipsRef.current);
      }

      const next = clipsRef.current.map((c) => (c.id === clipId ? updater(c) : c));
      if (commitHistory) {
        commitClips(next);
      } else {
        setClips(next);
      }
    },
    [commitClips]
  );

  const commitPendingSnapshot = useCallback(() => {
    if (!preDragSnapshotRef.current) return;
    const before = preDragSnapshotRef.current;
    preDragSnapshotRef.current = null;
    setPast((prev) => [...prev.slice(-(MAX_HISTORY_STEPS - 1)), before]);
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    let changed = false;
    setPast((prev) => {
      if (prev.length === 0) return prev;
      changed = true;
      const previous = prev[prev.length - 1];
      setFuture((f) => [cloneClips(clipsRef.current), ...f.slice(0, MAX_HISTORY_STEPS - 1)]);
      setClips(previous);
      return prev.slice(0, -1);
    });
    return changed;
  }, []);

  const redo = useCallback(() => {
    let changed = false;
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      changed = true;
      const next = prev[0];
      setPast((p) => [...p.slice(-(MAX_HISTORY_STEPS - 1)), cloneClips(clipsRef.current)]);
      setClips(next);
      return prev.slice(1);
    });
    return changed;
  }, []);

  return {
    clips,
    clipsRef,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    resetClips,
    commitClips,
    updateClip,
    commitPendingSnapshot,
    undo,
    redo,
  };
}
