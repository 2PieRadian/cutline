import { CLIP_PALETTE, TIMELINE_LEFT_PADDING_PX } from '../../constants/studio';
import type { AudioClip, SourceAudioFile } from '../../types/audio';
import { clamp, formatTimecode } from '../../utils/formatters';
import type { LaneGeometry } from '../../utils/laneLayout';

export function chooseTickStep(pxPerSec: number): { major: number; minor: number } {
  const candidates = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  for (const major of candidates) {
    if (major * pxPerSec >= 76) {
      return { major, minor: major / 5 };
    }
  }
  return { major: 300, minor: 60 };
}

export function timeToPixel(time: number, pxPerSec: number): number {
  return TIMELINE_LEFT_PADDING_PX + time * pxPerSec;
}

export function pixelToTime(px: number, pxPerSec: number): number {
  return Math.max(0, (px - TIMELINE_LEFT_PADDING_PX) / pxPerSec);
}

export function drawTimeRuler(
  canvas: HTMLCanvasElement,
  viewportWidth: number,
  scrollLeft: number,
  pixelsPerSecond: number
): void {
  const dpr = window.devicePixelRatio || 1;
  const height = 32;

  canvas.width = Math.max(1, Math.floor(viewportWidth * dpr));
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${viewportWidth}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, viewportWidth, height);

  const { major, minor } = chooseTickStep(pixelsPerSecond);
  const startSec = Math.max(0, Math.floor(pixelToTime(scrollLeft, pixelsPerSecond) / minor) * minor);
  const endSec = pixelToTime(scrollLeft + viewportWidth, pixelsPerSecond) + major;

  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textBaseline = 'top';

  const steps = Math.ceil((endSec - startSec) / minor);
  for (let i = 0; i <= steps; i++) {
    const t = Math.round((startSec + i * minor) * 10000) / 10000;
    const x = timeToPixel(t, pixelsPerSecond) - scrollLeft;
    if (x < -40 || x > viewportWidth + 40) continue;

    const isMajor = Math.abs(Math.round(t / major) * major - t) < 1e-4;
    ctx.strokeStyle = isMajor ? '#9aa4b6' : '#d5dbe6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, isMajor ? 16 : 23);
    ctx.lineTo(Math.round(x) + 0.5, height);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#5a6375';
      const label =
        major < 1 ? formatTimecode(t, true).slice(0, 7) : formatTimecode(t, false);
      ctx.fillText(label, x + 4, 4);
    }
  }
}

export function drawWaveforms(
  canvas: HTMLCanvasElement,
  clips: AudioClip[],
  sources: Record<string, SourceAudioFile>,
  laneById: Map<string, number>,
  laneGeometry: LaneGeometry,
  viewportWidth: number,
  scrollLeft: number,
  pixelsPerSecond: number
): void {
  const dpr = window.devicePixelRatio || 1;
  const height = laneGeometry.totalTrackHeight;

  canvas.width = Math.max(1, Math.floor(viewportWidth * dpr));
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${viewportWidth}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, viewportWidth, height);

  // Draw multi-track lane bands & horizontal dividers
  if (laneGeometry.laneCount > 1) {
    for (let lane = 0; lane < laneGeometry.laneCount; lane++) {
      const bounds = laneGeometry.getLaneBounds(lane);
      if (lane % 2 === 1) {
        ctx.fillStyle = 'rgba(17, 20, 27, 0.024)';
        ctx.fillRect(0, bounds.top, viewportWidth, bounds.height);
      }
      if (lane > 0) {
        ctx.strokeStyle = 'rgba(17, 20, 27, 0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(bounds.top) + 0.5);
        ctx.lineTo(viewportWidth, Math.round(bounds.top) + 0.5);
        ctx.stroke();
      }
    }
  }

  // Vertical time grid lines aligned to ruler major ticks
  const { major } = chooseTickStep(pixelsPerSecond);
  const startSec = Math.max(0, Math.floor(pixelToTime(scrollLeft, pixelsPerSecond) / major) * major);
  const endSec = pixelToTime(scrollLeft + viewportWidth, pixelsPerSecond) + major;

  ctx.strokeStyle = 'rgba(17, 20, 27, 0.05)';
  ctx.lineWidth = 1;
  for (let t = startSec; t <= endSec; t += major) {
    const x = Math.round(timeToPixel(t, pixelsPerSecond) - scrollLeft) + 0.5;
    if (x >= 0 && x <= viewportWidth) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  }

  // Render each clip strictly inside its own track lane bounds
  for (const clip of clips) {
    const src = sources[clip.sourceId];
    if (!src) continue;

    const xStart = timeToPixel(clip.startTime, pixelsPerSecond) - scrollLeft;
    const xEnd = timeToPixel(clip.startTime + clip.duration, pixelsPerSecond) - scrollLeft;
    if (xEnd < -4 || xStart > viewportWidth + 4) continue;

    const laneIdx = laneById.get(clip.id) ?? 0;
    const bounds = laneGeometry.getLaneBounds(laneIdx);
    const clipTop = bounds.clipTop;
    const clipHeight = bounds.clipHeight;
    const clipBottom = clipTop + clipHeight;
    const midY = clipTop + clipHeight / 2;
    const maxAmpPx = Math.max(12, (clipHeight - 36) / 2);

    const palette = CLIP_PALETTE[clip.color] ?? CLIP_PALETTE.cobalt;
    const drawW = Math.max(2, xEnd - xStart);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(xStart, clipTop, drawW, clipHeight, 10);
    ctx.fillStyle = palette.bg;
    ctx.fill();
    ctx.clip();

    // Center zero-crossing hairline
    ctx.strokeStyle = 'rgba(17, 20, 27, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xStart, Math.round(midY) + 0.5);
    ctx.lineTo(xEnd, Math.round(midY) + 0.5);
    ctx.stroke();

    const visibleLeft = Math.max(0, Math.floor(xStart));
    const visibleRight = Math.min(viewportWidth, Math.ceil(xEnd));
    const { mins, maxs, rms, samplesPerBucket } = src.overview;
    const totalBuckets = mins.length;
    const gainVis = clip.muted ? 0.3 : clip.gain;
    const fadeInPx = clip.fadeIn * pixelsPerSecond;
    const fadeOutPx = clip.fadeOut * pixelsPerSecond;

    for (let px = visibleLeft; px < visibleRight; px++) {
      const localX = px - xStart;
      const tInClip = localX / pixelsPerSecond;
      const tInClipNext = (localX + 1) / pixelsPerSecond;

      let env = gainVis;
      if (fadeInPx > 1 && localX < fadeInPx) {
        env *= 0.5 - 0.5 * Math.cos(Math.PI * (localX / fadeInPx));
      }
      const distFromRight = drawW - localX;
      if (fadeOutPx > 1 && distFromRight < fadeOutPx) {
        env *= 0.5 - 0.5 * Math.cos(Math.PI * (Math.max(0, distFromRight) / fadeOutPx));
      }

      const srcTimeA = clip.reversed
        ? clip.sourceStart + clip.duration - tInClipNext
        : clip.sourceStart + tInClip;
      const srcTimeB = clip.reversed
        ? clip.sourceStart + clip.duration - tInClip
        : clip.sourceStart + tInClipNext;

      const bStart = clamp(Math.floor((srcTimeA * src.sampleRate) / samplesPerBucket), 0, totalBuckets - 1);
      const bEnd = clamp(Math.ceil((srcTimeB * src.sampleRate) / samplesPerBucket), bStart + 1, totalBuckets);

      let peakMax = 0;
      let peakMin = 0;
      let rmsPeak = 0;
      for (let b = bStart; b < bEnd; b++) {
        if (maxs[b] > peakMax) peakMax = maxs[b];
        if (mins[b] < peakMin) peakMin = mins[b];
        if (rms[b] > rmsPeak) rmsPeak = rms[b];
      }

      const topPeak = Math.min(1, peakMax * env) * maxAmpPx;
      const botPeak = Math.min(1, Math.abs(peakMin) * env) * maxAmpPx;
      const rmsHalf = Math.min(1, rmsPeak * env) * maxAmpPx;

      ctx.fillStyle = palette.wave;
      ctx.fillRect(px, midY - topPeak, 1, Math.max(1.5, topPeak + botPeak));

      if (rmsHalf > 1) {
        ctx.fillStyle = palette.rms;
        ctx.fillRect(px, midY - rmsHalf, 1, Math.max(1.5, rmsHalf * 2));
      }
    }

    // Visual fade-in curve
    if (fadeInPx > 2) {
      ctx.beginPath();
      ctx.moveTo(xStart, clipTop);
      ctx.lineTo(xStart + fadeInPx, clipTop);
      ctx.quadraticCurveTo(xStart + fadeInPx * 0.45, clipTop + clipHeight * 0.25, xStart, clipBottom);
      ctx.closePath();
      ctx.fillStyle = 'rgba(17, 20, 27, 0.08)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(xStart, clipBottom);
      ctx.quadraticCurveTo(xStart + fadeInPx * 0.45, clipTop + clipHeight * 0.25, xStart + fadeInPx, clipTop);
      ctx.strokeStyle = palette.rms;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Visual fade-out curve
    if (fadeOutPx > 2) {
      const fx = xEnd - fadeOutPx;
      ctx.beginPath();
      ctx.moveTo(xEnd, clipTop);
      ctx.lineTo(fx, clipTop);
      ctx.quadraticCurveTo(fx + fadeOutPx * 0.55, clipTop + clipHeight * 0.25, xEnd, clipBottom);
      ctx.closePath();
      ctx.fillStyle = 'rgba(17, 20, 27, 0.08)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(fx, clipTop);
      ctx.quadraticCurveTo(fx + fadeOutPx * 0.55, clipTop + clipHeight * 0.25, xEnd, clipBottom);
      ctx.strokeStyle = palette.rms;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }
}
