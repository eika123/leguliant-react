import type { CSSProperties } from "react";
import healthBuffSvg from "../../../icons/buffs/health-buff.svg";
import regenBuffSvg from "../../../icons/buffs/regen-buff.svg";
import speedBuffSvg from "../../../icons/buffs/speed-buff.svg";
import {
  BUFF_DEFINITIONS,
  formatBuffRemainingTime,
  type ActiveBuff,
  type BuffType,
} from "../../game/state/buffs";
import "./buff-bar.css";

const BUFF_ICONS: Record<BuffType, string> = {
  speed: speedBuffSvg,
  health: healthBuffSvg,
  regen: regenBuffSvg,
};

const FULL_CIRCLE_DEG = 360;

export interface BuffBarProps {
  activeBuffs: readonly ActiveBuff[];
}

/** Displays active buffs in the upper-left corner with a WoW-style radial sweep and countdown timer. */
export function BuffBar({ activeBuffs }: BuffBarProps) {
  if (activeBuffs.length === 0) return null;

  return (
    <div className="buff-bar" aria-label="Active buffs">
      {activeBuffs.map((buff) => {
        const definition = BUFF_DEFINITIONS[buff.type];
        const remainingRatio =
          buff.durationSec > 0
            ? Math.max(0, Math.min(1, buff.remainingSec / buff.durationSec))
            : 0;
        const elapsedDeg = (1 - remainingRatio) * FULL_CIRCLE_DEG;
        const timeLabel = formatBuffRemainingTime(buff.remainingSec);

        const sweepStyle: CSSProperties & Record<string, string> = {
          "--buff-elapsed-deg": `${elapsedDeg}deg`,
        };

        return (
          <div
            key={buff.type}
            className="buff-slot"
            title={`${definition.label} (${timeLabel})`}
          >
            <div className={`buff-icon-frame buff-icon-frame--${buff.type}`}>
              <img
                src={BUFF_ICONS[buff.type]}
                alt={definition.label}
                className="buff-icon-image"
              />
              <div className="buff-cooldown-sweep" style={sweepStyle} />
            </div>
            <span className="buff-timer">{timeLabel}</span>
          </div>
        );
      })}
    </div>
  );
}

export default BuffBar;
