export type BuffType = "speed" | "health" | "regen";

export interface BuffDefinition {
  type: BuffType;
  label: string;
  /** Duration in seconds. `0` marks an instant pickup that does not stay in the buff bar. */
  durationSec: number;
  iconSizePx: number;
  pickupRadiusPx: number;
  /** Multiplier applied to bow charge duration while active (lower = faster draw). */
  chargeDurationMultiplier?: number;
  /** HP restored immediately on pickup. */
  instantHealAmount?: number;
  /** HP restored per second while active. */
  healPerSec?: number;
}

export interface GroundBuff {
  id: string;
  type: BuffType;
  x: number;
}

export interface ActiveBuff {
  type: BuffType;
  remainingSec: number;
  durationSec: number;
}

export const BUFF_DEFINITIONS: Record<BuffType, BuffDefinition> = {
  speed: {
    type: "speed",
    label: "Quick Draw",
    durationSec: 10,
    iconSizePx: 40,
    pickupRadiusPx: 36,
    chargeDurationMultiplier: 0.5,
  },
  health: {
    type: "health",
    label: "Healing Draught",
    durationSec: 0,
    iconSizePx: 40,
    pickupRadiusPx: 36,
    instantHealAmount: 35,
  },
  regen: {
    type: "regen",
    label: "Elven Renewal",
    durationSec: 10,
    iconSizePx: 40,
    pickupRadiusPx: 36,
    healPerSec: 8,
  },
};

export const INITIAL_GROUND_BUFFS: readonly GroundBuff[] = [
  { id: "initial-speed-buff", type: "speed", x: 260 },
  { id: "initial-health-buff", type: "health", x: 460 },
  { id: "initial-regen-buff", type: "regen", x: 660 },
];

export const BUFF_TICK_INTERVAL_MS = 100;
export const MS_PER_SECOND = 1000;

/** Returns the horizontal center coordinate of the archer sprite. */
export function getArcherCenterX(archerX: number, rigWidthPx: number): number {
  return archerX + rigWidthPx / 2;
}

/**
 * Adds a timed buff to `activeBuffs` or refreshes its remaining timer to full duration
 * when the same buff type is already active (WoW-style refresh).
 * Instant buffs (`durationSec <= 0`) do not appear in `activeBuffs`.
 */
export function applyBuff(
  activeBuffs: readonly ActiveBuff[],
  buffType: BuffType,
): ActiveBuff[] {
  const definition = BUFF_DEFINITIONS[buffType];
  if (definition.durationSec <= 0) {
    return [...activeBuffs];
  }

  const refreshedBuff: ActiveBuff = {
    type: buffType,
    remainingSec: definition.durationSec,
    durationSec: definition.durationSec,
  };

  const existingIndex = activeBuffs.findIndex((buff) => buff.type === buffType);
  if (existingIndex === -1) {
    return [...activeBuffs, refreshedBuff];
  }

  return activeBuffs.map((buff, index) =>
    index === existingIndex ? refreshedBuff : buff,
  );
}

/**
 * Collects any ground buffs within pickup range of the archer's center X,
 * returning remaining ground pickups, updated active buffs, and total instant heal.
 */
export function collectOverlappingBuffs(
  archerX: number,
  rigWidthPx: number,
  groundBuffs: readonly GroundBuff[],
  activeBuffs: readonly ActiveBuff[],
): {
  remainingGroundBuffs: GroundBuff[];
  activeBuffs: ActiveBuff[];
  collectedTypes: BuffType[];
  instantHealAmount: number;
} {
  const archerCenterX = getArcherCenterX(archerX, rigWidthPx);
  const remainingGroundBuffs: GroundBuff[] = [];
  const collectedTypes: BuffType[] = [];
  let nextActiveBuffs = [...activeBuffs];
  let instantHealAmount = 0;

  for (const groundBuff of groundBuffs) {
    const definition = BUFF_DEFINITIONS[groundBuff.type];
    const distancePx = Math.abs(archerCenterX - groundBuff.x);

    if (distancePx <= definition.pickupRadiusPx) {
      collectedTypes.push(groundBuff.type);
      instantHealAmount += definition.instantHealAmount ?? 0;
      nextActiveBuffs = applyBuff(nextActiveBuffs, groundBuff.type);
    } else {
      remainingGroundBuffs.push(groundBuff);
    }
  }

  return {
    remainingGroundBuffs,
    activeBuffs: nextActiveBuffs,
    collectedTypes,
    instantHealAmount,
  };
}

/** Decrements remaining time on all active buffs and removes any that have expired. */
export function stepActiveBuffs(
  activeBuffs: readonly ActiveBuff[],
  deltaTimeSec: number,
): ActiveBuff[] {
  if (activeBuffs.length === 0 || deltaTimeSec <= 0) {
    return [...activeBuffs];
  }

  return activeBuffs
    .map((buff) => ({
      ...buff,
      remainingSec: Math.max(0, buff.remainingSec - deltaTimeSec),
    }))
    .filter((buff) => buff.remainingSec > 0);
}

/** Computes total fractional heal-over-time amount granted during `deltaTimeSec`. */
export function calculateRegenHeal(
  activeBuffs: readonly ActiveBuff[],
  deltaTimeSec: number,
): number {
  if (activeBuffs.length === 0 || deltaTimeSec <= 0) return 0;

  let healAmount = 0;
  for (const buff of activeBuffs) {
    const healPerSec = BUFF_DEFINITIONS[buff.type].healPerSec;
    if (healPerSec !== undefined) {
      const effectiveDurationSec = Math.min(deltaTimeSec, buff.remainingSec);
      healAmount += healPerSec * effectiveDurationSec;
    }
  }
  return healAmount;
}

/**
 * Applies any active speed-buff multipliers to the base bow charge duration.
 * `usePowerCharge` captures this value at draw start so changes apply on the next draw.
 */
export function getEffectiveChargeDurationMs(
  baseDurationMs: number,
  activeBuffs: readonly ActiveBuff[],
): number {
  let effectiveDurationMs = baseDurationMs;
  for (const buff of activeBuffs) {
    const multiplier = BUFF_DEFINITIONS[buff.type].chargeDurationMultiplier;
    if (multiplier !== undefined) {
      effectiveDurationMs *= multiplier;
    }
  }
  return effectiveDurationMs;
}

/** Formats remaining buff time in WoW-style whole seconds (e.g. `"10s"`, `"1s"`). */
export function formatBuffRemainingTime(remainingSec: number): string {
  return `${Math.max(1, Math.ceil(remainingSec))}s`;
}
