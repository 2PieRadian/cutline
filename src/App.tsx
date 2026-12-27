import React, { useCallback, useMemo, useRef, useState } from 'react';
import { decodeAudioFile } from './audio/audioDecoder';
import { createDemoAudioFile } from './audio/demoGenerator';
import { exportProjectAudio, triggerBlobDownload } from './audio/exporter';
import { getProjectAudioSpecs, measureClipPeak } from './audio/timelineRenderer';
import { StudioDock } from './components/dock/StudioDock';
import { ToastBanner } from './components/feedback/ToastBanner';
import { StudioHeader } from './components/header/StudioHeader';
import { ExportModal } from './components/modals/ExportModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { SequenceStrip } from './components/sequence/SequenceStrip';
import { WaveformTimeline } from './components/timeline/WaveformTimeline';
import { ActionToolbar } from './components/toolbar/ActionToolbar';
import { EmptyWorkspace } from './components/workspace/EmptyWorkspace';
import { FileDropOverlay } from './components/workspace/FileDropOverlay';
import { COLOR_CYCLE } from './constants/studio';
import { useClipHistory } from './hooks/useClipHistory';
import { useFileDrop } from './hooks/useFileDrop';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { usePlayback } from './hooks/usePlayback';
import { useToast } from './hooks/useToast';
import type { AudioClip, ExportOptions, SourceAudioFile, TimeRange, ToolMode } from './types/audio';
import {
  closeClipGaps,
  deleteRangeOnClips,
  duplicateClip,
  extractRangeAsPart,
  getTimelineDuration,
  insertSilencePause,
  keepRangeOnClips,
  makeClipId,
  reorderClipsInSequence,
  splitClipAtTime,
} from './utils/clipOperations';
import { clamp, formatFileSize, formatSampleRate, formatShortTime } from './utils/formatters';

export const App: React.FC = () => {
  const [sources, setSources] = useState<Record<string, SourceAudioFile>>({});
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;

  const history = useClipHistory();
  const { clips, clipsRef } = history;

  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectionRange, setSelectionRange] = useState<TimeRange | null>(null);
  const [toolMode, setToolMode] = useState<ToolMode>('arrange');
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pixelsPerSecond, setPixelsPerSecond] = useState(85);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { toast, showToast } = useToast();

  const totalDuration = useMemo(() => getTimelineDuration(clips), [clips]);
  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? null,
    [clips, selectedClipId]
  );
  const projectSpecs = useMemo(() => getProjectAudioSpecs(clips, sources), [clips, sources]);
  const primarySource = useMemo(
    () => (clips[0] ? sources[clips[0].sourceId] : Object.values(sources)[0]) ?? null,
    [clips, sources]
  );
  const hasAudio = clips.length > 0;

  const playback = usePlayback({ clips, clipsRef, sourcesRef, totalDuration, selectionRange });

  // Load one or more audio files
  const loadAudioFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(
        (f) =>
          f.type.startsWith('audio/') ||
          /\.(wav|mp3|flac|m4a|aac|ogg|opus|webm|aif|aiff)$/i.test(f.name)
      );
      if (files.length === 0) {
        showToast('Please select a valid audio file (WAV, MP3, FLAC, M4A, or OGG).', 'error');
        return;
      }

      setIsLoadingFile(true);
      try {
        const decodedSources = await Promise.all(files.map(decodeAudioFile));
        const nextSources = { ...sourcesRef.current };
        let cursor = getTimelineDuration(clipsRef.current);
        const existingCount = clipsRef.current.length;

        const addedClips: AudioClip[] = decodedSources.map((src, i) => {
          nextSources[src.id] = src;
          const clip: AudioClip = {
            id: makeClipId(),
            sourceId: src.id,
            name: src.name,
            startTime: cursor,
            sourceStart: 0,
            duration: src.duration,
            gain: 1,
            fadeIn: 0,
            fadeOut: 0,
            muted: false,
            reversed: false,
            color: COLOR_CYCLE[(existingCount + i) % COLOR_CYCLE.length],
          };
          cursor += src.duration;
          return clip;
        });

        setSources(nextSources);
        const combined = [...clipsRef.current, ...addedClips];
        if (existingCount > 0) history.commitClips(combined);
        else history.resetClips(combined);

        setSelectedClipId(addedClips[0]?.id ?? null);
        setSelectionRange(null);

        if (existingCount === 0 && cursor > 0) {
          const targetWidth = Math.max(600, window.innerWidth - 120);
          setPixelsPerSecond(clamp(targetWidth / cursor, 16, 220));
          playback.setPlayheadTime(0);
        }

        const first = decodedSources[0];
        showToast(
          decodedSources.length === 1
            ? `Loaded "${first.name}" (${formatSampleRate(first.sampleRate)}, ${first.codecLabel})`
            : `Added ${decodedSources.length} audio files to timeline`,
          'success'
        );
      } catch (err) {
        showToast(
          `Could not load audio: ${err instanceof Error ? err.message : 'Unable to decode file.'}`,
          'error'
        );
      } finally {
        setIsLoadingFile(false);
      }
    },
    [clipsRef, history, playback, showToast]
  );

  const { isDraggingFiles, dropHandlers } = useFileDrop((files) => {
    void loadAudioFiles(files);
  });

  // Editing actions wired cleanly to pure clipOperations helpers
  const handleUndo = useCallback(() => {
    if (history.undo()) setSelectionRange(null);
  }, [history]);

  const handleRedo = useCallback(() => {
    if (history.redo()) setSelectionRange(null);
  }, [history]);

  const handleSplit = useCallback(() => {
    const t = playback.playheadRef.current;
    const res = splitClipAtTime(clipsRef.current, t, selectedClipId);
    if (!res) {
      showToast('Place the red playhead line inside an audio part to split it.');
      return;
    }
    history.commitClips(res.clips);
    setSelectedClipId(res.createdClipId);
    showToast(`Split at ${formatShortTime(t)} — drag either part to rearrange.`);
  }, [clipsRef, history, playback.playheadRef, selectedClipId, showToast]);

  const handleDuplicate = useCallback(() => {
    if (!selectedClipId) return showToast('Select an audio part to duplicate.');
    const res = duplicateClip(clipsRef.current, selectedClipId);
    if (!res) return;
    history.commitClips(res.clips);
    setSelectedClipId(res.copy.id);
    showToast(`Duplicated "${res.copy.name.replace(/ Copy$/, '')}".`);
  }, [clipsRef, history, selectedClipId, showToast]);

  const handleDeleteClip = useCallback(() => {
    if (!selectedClipId) return;
    const target = clipsRef.current.find((c) => c.id === selectedClipId);
    if (!target) return;
    const remaining = clipsRef.current.filter((c) => c.id !== selectedClipId);
    history.commitClips(remaining);
    setSelectedClipId(remaining[0]?.id ?? null);
    if (remaining.length === 0) {
      playback.stop();
      playback.setPlayheadTime(0);
    }
    showToast(`Removed "${target.name}".`);
  }, [clipsRef, history, playback, selectedClipId, showToast]);

  const handleCloseGaps = useCallback(() => {
    if (clipsRef.current.length === 0) return;
    history.commitClips(closeClipGaps(clipsRef.current));
    showToast('Closed all gaps between audio parts.');
  }, [clipsRef, history, showToast]);

  const handleInsertPause = useCallback(() => {
    if (clipsRef.current.length === 0) return;
    const anchor = selectedClip
      ? selectedClip.startTime + selectedClip.duration
      : playback.playheadRef.current;
    history.commitClips(insertSilencePause(clipsRef.current, anchor, 1.0));
    showToast(`Inserted a 1.0s silence pause at ${formatShortTime(anchor)}.`);
  }, [clipsRef, history, playback.playheadRef, selectedClip, showToast]);

  const handleReorder = useCallback(
    (fromIdx: number, toIdx: number) => {
      const res = reorderClipsInSequence(clipsRef.current, fromIdx, toIdx);
      if (!res) return;
      history.commitClips(res.clips);
      setSelectedClipId(res.movedClip.id);
      playback.setPlayheadTime(res.movedClip.startTime);
    },
    [clipsRef, history, playback]
  );

  const handleKeepSelection = useCallback(() => {
    if (!selectionRange) return;
    const kept = keepRangeOnClips(clipsRef.current, selectionRange);
    if (kept.length === 0) {
      showToast('The highlighted range does not contain any audio.', 'error');
      return;
    }
    history.commitClips(kept);
    setSelectedClipId(kept[0].id);
    setSelectionRange(null);
    playback.setPlayheadTime(0);
    showToast(`Trimmed project to ${formatShortTime(selectionRange.end - selectionRange.start)}.`, 'success');
  }, [clipsRef, history, playback, selectionRange, showToast]);

  const handleDeleteSelection = useCallback(() => {
    if (!selectionRange) return;
    const updated = deleteRangeOnClips(clipsRef.current, selectionRange);
    history.commitClips(updated);
    setSelectedClipId(updated[0]?.id ?? null);
    setSelectionRange(null);
    playback.setPlayheadTime(selectionRange.start);
    showToast(`Cut out ${formatShortTime(selectionRange.end - selectionRange.start)} and closed the gap.`);
  }, [clipsRef, history, playback, selectionRange, showToast]);

  const handleExtractSelection = useCallback(() => {
    if (!selectionRange) return;
    const { clips: updated, extractedId } = extractRangeAsPart(clipsRef.current, selectionRange);
    history.commitClips(updated);
    if (extractedId) setSelectedClipId(extractedId);
    setSelectionRange(null);
    setToolMode('arrange');
    showToast('Extracted selection as its own movable part.');
  }, [clipsRef, history, selectionRange, showToast]);

  const handleClipVolumeChange = useCallback(
    (clipId: string, gain: number, commitHistory: boolean) => {
      const nextMuted = gain <= 0.001 ? true : false;
      history.updateClip(clipId, (c) => ({ ...c, gain, muted: nextMuted }), commitHistory);
      playback.setClipVolume(clipId, gain, nextMuted);
    },
    [history, playback]
  );

  const handleClipMuteToggle = useCallback(
    (clipId: string) => {
      const clip = clipsRef.current.find((c) => c.id === clipId);
      if (!clip) return;
      const nextMuted = !clip.muted;
      history.updateClip(clipId, (c) => ({ ...c, muted: nextMuted }), true);
      playback.setClipVolume(clipId, clip.gain, nextMuted);
    },
    [clipsRef, history, playback]
  );

  const handleNormalizeSelected = useCallback(() => {
    if (!selectedClip) return;
    const src = sources[selectedClip.sourceId];
    if (!src) return;
    const peak = measureClipPeak(selectedClip, src);
    if (peak <= 0.0001) return showToast('This part is silent and cannot be normalized.');
    const gain = clamp(0.944 / peak, 0.05, 2.0);
    history.updateClip(selectedClip.id, (c) => ({ ...c, gain, muted: false }), true);
    playback.setClipVolume(selectedClip.id, gain, false);
    showToast(`Normalized "${selectedClip.name}" to ${Math.round(gain * 100)}%.`);
  }, [history, playback, selectedClip, showToast, sources]);

  const handleResetSelected = useCallback(() => {
    if (!selectedClip) return;
    history.updateClip(
      selectedClip.id,
      (c) => ({ ...c, gain: 1, fadeIn: 0, fadeOut: 0, muted: false, reversed: false }),
      true
    );
    playback.setClipVolume(selectedClip.id, 1, false);
    showToast('Reset part volume, fades, and direction to original.');
  }, [history, playback, selectedClip, showToast]);

  const handleExport = useCallback(
    async (options: ExportOptions) => {
      setIsExporting(true);
      try {
        const result = await exportProjectAudio(
          clipsRef.current,
          sourcesRef.current,
          options,
          selectedClipId,
          selectionRange
        );
        triggerBlobDownload(result.blob, result.fileName);
        setShowExportModal(false);
        showToast(
          `Saved "${result.fileName}" (${formatFileSize(result.fileSize)} — ${result.losslessMethod})`,
          'success'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
      } finally {
        setIsExporting(false);
      }
    },
    [clipsRef, selectedClipId, selectionRange, showToast]
  );

  // Zoom controls
  const zoomIn = useCallback(() => setPixelsPerSecond((p) => clamp(Math.round(p * 1.35), 10, 800)), []);
  const zoomOut = useCallback(() => setPixelsPerSecond((p) => clamp(Math.round(p / 1.35), 10, 800)), []);
  const zoomFit = useCallback(() => {
    if (totalDuration <= 0) return;
    setPixelsPerSecond(clamp(Math.max(480, window.innerWidth - 96) / totalDuration, 10, 400));
  }, [totalDuration]);
  const wheelZoom = useCallback(
    (deltaY: number) => setPixelsPerSecond((p) => clamp(deltaY < 0 ? p * 1.15 : p / 1.15, 10, 800)),
    []
  );

  useKeyboardShortcuts({
    hasAudio,
    selectionRange,
    totalDuration,
    isModalOpen: showExportModal,
    onEscape: () => {
      if (showExportModal) setShowExportModal(false);
      else if (showShortcutsModal) setShowShortcutsModal(false);
      else setSelectionRange(null);
    },
    onUndo: handleUndo,
    onRedo: handleRedo,
    onTogglePlay: playback.togglePlay,
    onSplit: handleSplit,
    onDuplicate: handleDuplicate,
    onDeleteClip: handleDeleteClip,
    onDeleteSelection: handleDeleteSelection,
    onToolModeChange: setToolMode,
    onToggleLoop: () => playback.setLoopEnabled((l) => !l),
    onJumpStart: () => playback.seek(0),
    onJumpEnd: () => playback.seek(totalDuration),
    onSkipBy: playback.skipBy,
    onZoomIn: zoomIn,
    onZoomOut: zoomOut,
    onZoomFit: zoomFit,
  });

  const openFilePicker = () => fileInputRef.current?.click();

  return (
    <div className="studio-shell" {...dropHandlers}>
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.flac,.m4a,.aac,.ogg,.opus,.webm"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) {
            void loadAudioFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <FileDropOverlay isOpen={isDraggingFiles} />

      <StudioHeader
        hasAudio={hasAudio}
        isLoadingFile={isLoadingFile}
        specs={projectSpecs}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onOpenFiles={openFilePicker}
        onOpenExport={() => {
          playback.stop();
          setShowExportModal(true);
        }}
      />

      <ActionToolbar
        hasAudio={hasAudio}
        clipCount={clips.length}
        hasSelectedClip={Boolean(selectedClip)}
        hasSelectionRange={Boolean(selectionRange)}
        toolMode={toolMode}
        snapEnabled={snapEnabled}
        pixelsPerSecond={pixelsPerSecond}
        onToolModeChange={setToolMode}
        onSplit={handleSplit}
        onDuplicate={handleDuplicate}
        onInsertPause={handleInsertPause}
        onDelete={handleDeleteClip}
        onToggleSnap={() => setSnapEnabled((s) => !s)}
        onCloseGaps={handleCloseGaps}
        onExtractSelection={handleExtractSelection}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onZoomChange={setPixelsPerSecond}
        onZoomFit={zoomFit}
      />

      {!hasAudio ? (
        <EmptyWorkspace
          isLoadingFile={isLoadingFile}
          onOpenFiles={openFilePicker}
          onLoadSample={() => void loadAudioFiles([createDemoAudioFile()])}
        />
      ) : (
        <>
          <WaveformTimeline
            clips={clips}
            sources={sources}
            selectedClipId={selectedClipId}
            playheadTime={playback.playheadTime}
            isPlaying={playback.isPlaying}
            selectionRange={selectionRange}
            toolMode={toolMode}
            pixelsPerSecond={pixelsPerSecond}
            snapEnabled={snapEnabled}
            totalDuration={totalDuration}
            onSelectClip={setSelectedClipId}
            onSeek={playback.seek}
            onUpdateClip={history.updateClip}
            onClipVolumeChange={handleClipVolumeChange}
            onClipMuteToggle={handleClipMuteToggle}
            onCommitClipSnapshot={history.commitPendingSnapshot}
            onSelectionChange={setSelectionRange}
            onKeepSelection={handleKeepSelection}
            onDeleteSelection={handleDeleteSelection}
            onExtractSelection={handleExtractSelection}
            onLoopSelection={() => selectionRange && playback.startLoopRange(selectionRange)}
            onWheelZoom={wheelZoom}
          />

          <SequenceStrip
            clips={clips}
            selectedClipId={selectedClipId}
            onSelectClip={(id) => {
              setSelectedClipId(id);
              const found = clips.find((c) => c.id === id);
              if (found) playback.seek(found.startTime);
            }}
            onReorderClips={handleReorder}
            onAddAudioClick={openFilePicker}
          />
        </>
      )}

      <StudioDock
        hasAudio={hasAudio}
        isPlaying={playback.isPlaying}
        playheadTime={playback.playheadTime}
        totalDuration={totalDuration}
        loopEnabled={playback.loopEnabled}
        playbackRate={playback.playbackRate}
        masterVolume={playback.masterVolume}
        meterLevels={playback.meterLevels}
        selectedClip={selectedClip}
        onTogglePlay={playback.togglePlay}
        onJumpStart={() => playback.seek(0)}
        onSkipBy={playback.skipBy}
        onToggleLoop={() => playback.setLoopEnabled((l) => !l)}
        onPlaybackRateChange={playback.setPlaybackRate}
        onMasterVolumeChange={playback.setMasterVolume}
        onUpdateSelectedClip={(updater, commit) => {
          if (!selectedClipId) return;
          const prev = clipsRef.current.find((c) => c.id === selectedClipId);
          history.updateClip(selectedClipId, updater, commit);
          if (prev) {
            const next = updater(prev);
            if (next.gain !== prev.gain || next.muted !== prev.muted) {
              playback.setClipVolume(selectedClipId, next.gain, next.muted);
            }
          }
        }}
        onCommitClipChange={history.commitPendingSnapshot}
        onNormalizeSelectedClip={handleNormalizeSelected}
        onResetSelectedClipEdits={handleResetSelected}
      />

      <ExportModal
        isOpen={showExportModal}
        clips={clips}
        sources={sources}
        selectedClipId={selectedClipId}
        selectionRange={selectionRange}
        defaultFileName={primarySource?.name ?? 'cutline-audio'}
        isExporting={isExporting}
        onClose={() => setShowExportModal(false)}
        onExport={(opts) => void handleExport(opts)}
      />

      <ShortcutsModal isOpen={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />

      <ToastBanner toast={toast} />
    </div>
  );
};

export default App;
