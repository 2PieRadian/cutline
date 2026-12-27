---
version: "1.0"
name: "Cutline Audio Studio Design System"
mode: "operate"
references:
  - docs/design-references/ui-design-elevenlabs.md
  - docs/design-references/anti-ai-slop-frontend-design.md
  - docs/design-references/anti-ai-slop-impeccable.md
  - docs/design-references/impeccable-mode-operate.md
  - docs/design-references/impeccable-craft-floor.md
---

# Cutline — Design Specification

## 1. Visual Thesis & Operating Mode
Cutline is an **Operate-mode** daylight precision audio workstation for cutting, clipping, arranging, and exporting audio in lossless original quality. Instead of cliché dark neon DAWs or generic SaaS templates, Cutline pairs a calm, low-glare studio desk surface with high-contrast slate ink and a disciplined split-complementary acoustic color palette where every hue encodes a specific editing role.

## 2. Color Theory (60 / 30 / 10 Split-Complementary Acoustic System)
All text pairings exceed WCAG AA (≥ 4.5:1 body, ≥ 3:1 large UI).

- **60% Neutral Studio Surfaces**
  - `--bg-canvas: #F3F5F8` — Outer studio desk floor
  - `--bg-surface: #FFFFFF` — Primary panels, toolbar, inspector, clip tray
  - `--bg-recessed: #EAECEF` — Timeline track well, ruler gutter, meter wells
  - `--bg-hover: #F7F8FA` — Subtle control hover state
  - `--border-subtle: #E1E5EC` — Structural 1px hairlines
  - `--border-strong: #C9D0DC` — Input and button borders
- **30% Precision Slate Ink**
  - `--ink-primary: #11141B` — Headings, active primary buttons, active waveforms
  - `--ink-secondary: #474E5D` — Body copy, control labels (7.8:1 on white)
  - `--ink-muted: #666F80` — Ruler marks, hints, inactive metadata (5.0:1 on white)
- **10% Role-Bound Accents**
  - `--accent-cobalt: #1D5CE5` (`--accent-cobalt-hover: #1649B8`, `--accent-cobalt-soft: #EAF1FE`) — Selected clip, active range, focus rings
  - `--accent-vermilion: #D94626` (`--accent-vermilion-soft: #FDEEEB`) — Playhead needle, live split guide, destructive confirmation
  - `--accent-teal: #0F766E` (`--accent-teal-soft: #E6F4F2`) — Lossless verification & export completion
  - **Clip Organization Palette (Low-Saturation Studio Tags)**
    - Cobalt `#2563EB` / `#EDF3FE`
    - Teal `#0F766E` / `#E9F5F3`
    - Ochre `#B45309` / `#FDF3E7`
    - Plum `#6D28D9` / `#F2EEFD`
    - Slate `#334155` / `#EEF1F5`

## 3. Typography
- **UI & Headings:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif`
  - Clear weight steps (400 body, 500 controls, 600 labels/titles, 700 brand/headings)
  - Tight heading tracking (`-0.02em` max, never tighter than `-0.04em`)
  - Sentence case everywhere — no ALL-CAPS eyebrows or kicker labels
- **Measurements & Timecodes ONLY:** `'JetBrains Mono', monospace` with `font-variant-numeric: tabular-nums` strictly for timestamps, sample rates, bit depths, and durations.

## 4. Layout & Signature Move
- **App Shell First:** Full-viewport fixed workspace (`100dvh`) with four clear regions:
  1. **Top Studio Header (56px):** Brand mark, active project audio format summary, Undo/Redo, Add Audio, and primary **Export Audio** action.
  2. **Action Toolbar (48px):** Plain-language editing actions (Select / Range mode, Split at Playhead, Keep Selection, Remove Selection, Duplicate, Delete, Snap toggle, Close Gaps, Zoom controls).
  3. **Precision Waveform Stage (Flexible Center):** Time ruler, interactive high-DPI waveform canvas with directly draggable clips, edge trim handles, corner fade handles, magnetic snap guides, and a vermilion playhead needle.
  4. **Bottom Dock (Transport + Context Inspector):** Transport controls + stereo level meter on the left; selected clip controls (Name, Volume, Fade In/Out, Trim times, Reverse, Normalize, Color Tag) + Part Sequence Strip on the right.
- **Signature Move:** Direct-manipulation magnetic clip timeline paired with a synchronized tactile **Part Sequence Strip** — allowing both precision sample-accurate trimming and effortless block-by-block song arrangement.

## 5. Anti-AI-Slop Rules Enforced
- No purple-indigo gradients, no gradient text, no glassmorphism blur decoration.
- No identical 3-card marketing grids or nested cards inside cards.
- No ALL-CAPS eyebrow labels above headings, no middle-dot metadata spam.
- No green pulsing status dots, no lightning/flash icons.
- No emoji standing in for icons — crisp 1.75px stroke icons only.
- User selection disabled (`user-select: none`) on all interactive controls and waveform surfaces.
- Plain, active-voice copy ("Split at Playhead", "Keep Selection", "Export Original Quality").
