import React from 'react';
import type { MeterLevels } from '../../audio/playbackEngine';

interface LevelMeterProps {
  levels: MeterLevels;
}

export const LevelMeter: React.FC<LevelMeterProps> = ({ levels }) => {
  const leftPct = Math.min(100, Math.round(levels.left * 100));
  const rightPct = Math.min(100, Math.round(levels.right * 100));

  const meterClass = (pct: number) =>
    pct >= 96 ? 'meter-fill is-clip' : pct >= 76 ? 'meter-fill is-hot' : 'meter-fill';

  return (
    <div className="level-meter" aria-label="Stereo output level meter">
      <div className="meter-row">
        <span className="meter-ch">L</span>
        <div className="meter-track">
          <div className={meterClass(leftPct)} style={{ width: `${leftPct}%` }} />
        </div>
      </div>
      <div className="meter-row">
        <span className="meter-ch">R</span>
        <div className="meter-track">
          <div className={meterClass(rightPct)} style={{ width: `${rightPct}%` }} />
        </div>
      </div>
    </div>
  );
};
