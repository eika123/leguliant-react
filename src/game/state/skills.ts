export type SkillId = "fire-arrows";

export interface SkillDefinition {
  id: SkillId;
  label: string;
  hotkeyLabel: string;
  keyCode: string;
  charges: number;
  cooldownSec: number;
}

export interface SkillState {
  id: SkillId;
  remainingCharges: number;
  cooldownRemainingSec: number;
  cooldownDurationSec: number;
}

export const SKILL_DEFINITIONS: Record<SkillId, SkillDefinition> = {
  "fire-arrows": {
    id: "fire-arrows",
    label: "Fire Arrows",
    hotkeyLabel: "1",
    keyCode: "Digit1",
    charges: 25,
    cooldownSec: 30,
  },
};

export const SKILL_LIST: readonly SkillDefinition[] = [
  SKILL_DEFINITIONS["fire-arrows"],
];

/** Creates the initial ready-to-use state map for all player skills. */
export function createInitialSkillStates(): Record<SkillId, SkillState> {
  return {
    "fire-arrows": {
      id: "fire-arrows",
      remainingCharges: 0,
      cooldownRemainingSec: 0,
      cooldownDurationSec: SKILL_DEFINITIONS["fire-arrows"].cooldownSec,
    },
  };
}

/**
 * Activates a skill if it is off cooldown, granting its full charge count
 * and starting its cooldown timer immediately.
 */
export function tryActivateSkill(state: SkillState): SkillState {
  if (state.cooldownRemainingSec > 0) {
    return state;
  }

  const definition = SKILL_DEFINITIONS[state.id];
  return {
    ...state,
    remainingCharges: definition.charges,
    cooldownRemainingSec: definition.cooldownSec,
    cooldownDurationSec: definition.cooldownSec,
  };
}

/** Spends one fire-arrow charge if available, returning whether the shot is ignited. */
export function consumeSkillCharge(state: SkillState): {
  state: SkillState;
  didConsume: boolean;
} {
  if (state.remainingCharges <= 0) {
    return { state, didConsume: false };
  }

  return {
    state: {
      ...state,
      remainingCharges: state.remainingCharges - 1,
    },
    didConsume: true,
  };
}

/** Advances cooldown timers for all skills by `deltaTimeSec`. */
export function stepSkills(
  skills: Record<SkillId, SkillState>,
  deltaTimeSec: number,
): Record<SkillId, SkillState> {
  const current = skills["fire-arrows"];
  if (current.cooldownRemainingSec <= 0 || deltaTimeSec <= 0) {
    return skills;
  }

  return {
    ...skills,
    "fire-arrows": {
      ...current,
      cooldownRemainingSec: Math.max(
        0,
        current.cooldownRemainingSec - deltaTimeSec,
      ),
    },
  };
}
