import React, { useEffect, useMemo, useState } from 'react';
import { Download, ShieldCheck, X } from 'lucide-react';
import { canExportMp3DirectStream } from '../../audio/mp3Parser';
import { getProjectAudioSpecs } from '../../audio/timelineRenderer';
import { estimateWavSizeBytes } from '../../audio/wavEncoder';
import { useAnimatedVisibility } from '../../hooks/useAnimatedVisibility';
import type {
  AudioClip,
  ExportFormat,
  ExportOptions,
  ExportScope,
  SourceAudioFile,
  TimeRange,
} from '../../types/audio';
import {
  formatChannelLabel,
  formatFileSize,
  formatSampleRate,
  formatTimecode,
} from '../../utils/formatters';

interface ExportModalProps {
  isOpen: boolean;
  clips: AudioClip[];
  sources: Record<string, SourceAudioFile>;
  selectedClipId: string | null;
  selectionRange: TimeRange | null;
  defaultFileName: string;
  isExporting: boolean;
  onClose: () => void;
  onExport: (options: ExportOptions) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  clips,
  sources,
  selectedClipId,
  selectionRange,
  defaultFileName,
  isExporting,
  onClose,
  onExport,
}) => {
  const { shouldRender, isClosing } = useAnimatedVisibility(isOpen, 170);
  const specs = useMemo(() => getProjectAudioSpecs(clips, sources), [clips, sources]);

  const [scope, setScope] = useState<ExportScope>('timeline');
  const [fileName, setFileName] = useState<string>(`${defaultFileName}-edited`);

  useEffect(() => {
    if (isOpen) {
      setFileName(`${defaultFileName}-edited`);
      setScope('timeline');
    }
  }, [defaultFileName, isOpen]);

  const activeWindow = useMemo(() => {
    if (scope === 'selected-clip' && selectedClipId) {
      const c = clips.find((x) => x.id === selectedClipId);
      if (c) return { start: c.startTime, end: c.startTime + c.duration, targetClips: [c] };
    }
    if (scope === 'selected-range' && selectionRange) {
      return { start: selectionRange.start, end: selectionRange.end, targetClips: clips };
    }
    const end = clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
    return { start: 0, end, targetClips: clips };
  }, [clips, scope, selectedClipId, selectionRange]);

  const mp3Check = useMemo(
    () =>
      canExportMp3DirectStream(activeWindow.targetClips, sources, {
        start: activeWindow.start,
        end: activeWindow.end,
      }),
    [activeWindow, sources]
  );

  const recommendedFormat: ExportFormat = useMemo(() => {
    if (mp3Check.eligible) return 'mp3-stream';
    if (specs.isFloat && specs.bitDepth === 32) return 'wav-32f';
    if (specs.bitDepth === 16) return 'wav-16';
    return 'wav-24';
  }, [mp3Check.eligible, specs.bitDepth, specs.isFloat]);

  const [format, setFormat] = useState<ExportFormat>(recommendedFormat);

  useEffect(() => {
    if (isOpen) setFormat(recommendedFormat);
  }, [isOpen, recommendedFormat]);

  const effectiveFormat = format === 'mp3-stream' && !mp3Check.eligible ? 'wav-24' : format;
  const duration = Math.max(0, activeWindow.end - activeWindow.start);

  const estimatedSize = useMemo(() => {
    if (effectiveFormat === 'mp3-stream') {
      const src = Object.values(sources)[0];
      if (src && src.duration > 0) return Math.round((duration / src.duration) * src.fileSize);
      return Math.round(duration * 32000);
    }
    const bitDepth = effectiveFormat === 'wav-16' ? 16 : effectiveFormat === 'wav-32f' ? 32 : 24;
    return estimateWavSizeBytes(duration, specs.sampleRate, specs.numChannels, bitDepth);
  }, [duration, effectiveFormat, sources, specs.numChannels, specs.sampleRate]);

  if (!shouldRender) return null;

  return (
    <div
      className={`modal-backdrop ${isClosing ? 'is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isExporting) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="export-modal-title" className="modal-title">
            Export Original Quality
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close export dialog"
            onClick={onClose}
            disabled={isExporting}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label className="form-label" htmlFor="export-filename">
              File name
            </label>
            <input
              id="export-filename"
              type="text"
              className="text-input"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="my-edited-audio"
            />
          </div>

          <div className="form-group">
            <span className="form-label">What to export</span>
            <div className="scope-pills">
              <button
                type="button"
                className={`scope-pill ${scope === 'timeline' ? 'is-active' : ''}`}
                onClick={() => setScope('timeline')}
              >
                Full arrangement
              </button>
              <button
                type="button"
                className={`scope-pill ${scope === 'selected-clip' ? 'is-active' : ''}`}
                disabled={!selectedClipId}
                onClick={() => setScope('selected-clip')}
              >
                Selected part only
              </button>
              <button
                type="button"
                className={`scope-pill ${scope === 'selected-range' ? 'is-active' : ''}`}
                disabled={!selectionRange}
                onClick={() => setScope('selected-range')}
              >
                Highlighted range
              </button>
            </div>
          </div>

          <div className="form-group">
            <span className="form-label">Uncompressed / Lossless format</span>
            <div className="option-list">
              {mp3Check.eligible && (
                <button
                  type="button"
                  className={`radio-option ${effectiveFormat === 'mp3-stream' ? 'is-selected' : ''}`}
                  onClick={() => setFormat('mp3-stream')}
                >
                  <div>
                    <div className="radio-option-title">Original MP3 (Direct Stream Copy)</div>
                    <div className="radio-option-desc">
                      Splices original MP3 frames directly with zero decoding or re-compression.
                    </div>
                  </div>
                  <span className="radio-badge">Bit-exact</span>
                </button>
              )}

              <button
                type="button"
                className={`radio-option ${effectiveFormat === 'wav-24' ? 'is-selected' : ''}`}
                onClick={() => setFormat('wav-24')}
              >
                <div>
                  <div className="radio-option-title">WAV 24-bit PCM (Uncompressed)</div>
                  <div className="radio-option-desc">
                    Studio mastering quality. Preserves full dynamic range with zero compression.
                  </div>
                </div>
                {specs.bitDepth === 24 && !specs.isFloat && (
                  <span className="radio-badge">Matches source</span>
                )}
              </button>

              <button
                type="button"
                className={`radio-option ${effectiveFormat === 'wav-16' ? 'is-selected' : ''}`}
                onClick={() => setFormat('wav-16')}
              >
                <div>
                  <div className="radio-option-title">WAV 16-bit PCM (Uncompressed CD Quality)</div>
                  <div className="radio-option-desc">
                    Universal compatibility across all players with zero lossy compression.
                  </div>
                </div>
                {specs.bitDepth === 16 && <span className="radio-badge">Matches source</span>}
              </button>

              <button
                type="button"
                className={`radio-option ${effectiveFormat === 'wav-32f' ? 'is-selected' : ''}`}
                onClick={() => setFormat('wav-32f')}
              >
                <div>
                  <div className="radio-option-title">WAV 32-bit Float (Zero Clipping / Archive)</div>
                  <div className="radio-option-desc">
                    Exact internal floating-point samples. Best if importing into a DAW next.
                  </div>
                </div>
                {specs.isFloat && <span className="radio-badge">Matches source</span>}
              </button>
            </div>
          </div>

          <div className="export-summary-box">
            <div className="summary-item">
              <span className="summary-key">Sample rate</span>
              <span className="summary-val">{formatSampleRate(specs.sampleRate)} (Original)</span>
            </div>
            <div className="summary-item">
              <span className="summary-key">Channels</span>
              <span className="summary-val">{formatChannelLabel(specs.numChannels)}</span>
            </div>
            <div className="summary-item">
              <span className="summary-key">Output duration</span>
              <span className="summary-val">{formatTimecode(duration, true)}</span>
            </div>
            <div className="summary-item">
              <span className="summary-key">Estimated size</span>
              <span className="summary-val">{formatFileSize(estimatedSize)}</span>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <span className="modal-lossless-note">
            <ShieldCheck size={15} />
            100% local, zero compression
          </span>

          <div className="modal-footer-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isExporting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isExporting || duration <= 0.005}
              onClick={() => onExport({ format: effectiveFormat, scope, fileName })}
            >
              {isExporting ? (
                'Rendering...'
              ) : (
                <>
                  <Download size={15} />
                  Save {effectiveFormat === 'mp3-stream' ? 'MP3' : 'WAV'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
