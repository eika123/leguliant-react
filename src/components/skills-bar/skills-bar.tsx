import type { CSSProperties } from "react";
import doubleShotSvg from "../../../icons/skills/double-shot.svg";
import fireArrowsSvg from "../../../icons/skills/fire-arrows.svg";
import {
  SKILL_LIST,
  type SkillId,
  type SkillState,
} from "../../game/state/skills";
import "./skills-bar.css";

const SKILL_ICONS: Record<SkillId, string> = {
  "fire-arrows": fireArrowsSvg,
  "double-shot": doubleShotSvg,
};

const FULL_CIRCLE_DEG = 360;

export interface SkillsBarProps {
  skills: Record<SkillId, SkillState>;
  onActivateSkill: (skillId: SkillId) => void;
}

/** WoW-style bottom action bar displaying hotkeys, remaining charges, and cooldown sweeps. */
export function SkillsBar({ skills, onActivateSkill }: SkillsBarProps) {
  return (
    <div className="skills-bar" aria-label="Skills bar">
      {SKILL_LIST.map((definition) => {
        const skill = skills[definition.id];
        const isOnCooldown = skill.cooldownRemainingSec > 0;
        const hasCharges = skill.remainingCharges > 0;
        const remainingRatio =
          skill.cooldownDurationSec > 0
            ? Math.max(
                0,
                Math.min(
                  1,
                  skill.cooldownRemainingSec / skill.cooldownDurationSec,
                ),
              )
            : 0;
        const elapsedDeg = isOnCooldown
          ? (1 - remainingRatio) * FULL_CIRCLE_DEG
          : 0;
        const sweepStyle: CSSProperties & Record<string, string> = {
          "--skill-elapsed-deg": `${elapsedDeg}deg`,
        };

        return (
          <button
            key={definition.id}
            type="button"
            className={`skill-slot${hasCharges ? " skill-slot--active" : ""}`}
            disabled={isOnCooldown}
            onClick={() => onActivateSkill(definition.id)}
            title={`${definition.label} (${definition.hotkeyLabel}) — ${definition.description}, ${definition.cooldownSec}s cooldown`}
          >
            <img
              src={SKILL_ICONS[definition.id]}
              alt={definition.label}
              className="skill-icon"
            />
            {isOnCooldown && (
              <>
                <div className="skill-cooldown-sweep" style={sweepStyle} />
                <span className="skill-cooldown-text">
                  {Math.ceil(skill.cooldownRemainingSec)}
                </span>
              </>
            )}
            <span className="skill-hotkey">{definition.hotkeyLabel}</span>
            {hasCharges && (
              <span className="skill-charges">{skill.remainingCharges}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default SkillsBar;
