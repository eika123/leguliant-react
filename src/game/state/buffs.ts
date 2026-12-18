export type BuffType = "speed" | "health";

export interface BuffDefinition {
  type: BuffType;
  label: string;
  durationSec: number;
  iconSizePx: number;
  pickupRadiusPx: number;
  /** Multiplier applied to bow charge duration while active (lower = faster draw). */
  chargeDurationMultiplier?: number;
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
    label: "Vitality",
    durationSec: 12,
    iconSizePx: 40,
    pickupRadiusPx: 36,
  },
};

export const INITIAL_GROUND_BUFFS: readonly GroundBuff[] = [
  { id: "initial-speed-buff", type: "speed", x: 260 },
  { id: "initial-health-buff", type: "health", x: 460 },
];

export const BUFF_TICK_INTERVAL_MS = 100;
export const MS_PER_SECOND = 1000;

/** Returns the horizontal center coordinate of the archer sprite. */
export function getArcherCenterX(archerX: number, rigWidthPx: number): number {
  return archerX + rigWidthPx / 2;
}

/**
 * Adds a buff to `activeBuffs` or refreshes its remaining timer to full duration
 * when the same buff type is already active (WoW-style refresh).
 */
export function applyBuff(
  activeBuffs: readonly ActiveBuff[],
  buffType: BuffType,
): ActiveBuff[] {
  const definition = BUFF_DEFINITIONS[buffType];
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
 * returning the remaining ground pickups and updated active buffs list.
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
} {
  const archerCenterX = getArcherCenterX(archerX, rigWidthPx);
  const remainingGroundBuffs: GroundBuff[] = [];
  const collectedTypes: BuffType[] = [];
  let nextActiveBuffs = [...activeBuffs];

  for (const groundBuff of groundBuffs) {
    const pickupRadiusPx = BUFF_DEFINITIONS[groundBuff.type].pickupRadiusPx;
    const distancePx = Math.abs(archerCenterX - groundBuff.x);

    if (distancePx <= pickupRadiusPx) {
      collectedTypes.push(groundBuff.type);
      nextActiveBuffs = applyBuff(nextActiveBuffs, groundBuff.type);
    } else {
      remainingGroundBuffs.push(groundBuff);
    }
  }

  return {
    remainingGroundBuffs,
    activeBuffs: nextActiveBuffs,
    collectedTypes,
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
