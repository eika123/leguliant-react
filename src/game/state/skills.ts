export type SkillId = "fire-arrows" | "double-shot";

export interface SkillDefinition {
  id: SkillId;
  label: string;
  hotkeyLabel: string;
  keyCode: string;
  charges: number;
  cooldownSec: number;
  description: string;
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
    description: "25 fire arrows",
  },
  "double-shot": {
    id: "double-shot",
    label: "Double Shot",
    hotkeyLabel: "2",
    keyCode: "Digit2",
    charges: 10,
    cooldownSec: 20,
    description: "10 double-arrow volleys",
  },
};

export const SKILL_LIST: readonly SkillDefinition[] = [
  SKILL_DEFINITIONS["fire-arrows"],
  SKILL_DEFINITIONS["double-shot"],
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
    "double-shot": {
      id: "double-shot",
      remainingCharges: 0,
      cooldownRemainingSec: 0,
      cooldownDurationSec: SKILL_DEFINITIONS["double-shot"].cooldownSec,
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

/** Spends one charge of a skill if available, returning whether it was consumed. */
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
  if (deltaTimeSec <= 0) {
    return skills;
  }

  let hasChanged = false;
  const nextSkills = { ...skills };

  for (const definition of SKILL_LIST) {
    const current = skills[definition.id];
    if (current.cooldownRemainingSec <= 0) {
      continue;
    }

    hasChanged = true;
    nextSkills[definition.id] = {
      ...current,
      cooldownRemainingSec: Math.max(
        0,
        current.cooldownRemainingSec - deltaTimeSec,
      ),
    };
  }

  return hasChanged ? nextSkills : skills;
}
