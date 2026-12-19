import { getRandomInt, interpolateBetween, limitToRange } from "../math";
import type { EnemyType } from "./enemies";

export type MissionStatus = "active" | "victory" | "defeated";

export interface MissionState {
  elapsedSec: number;
  remainingSec: number;
  spawnCooldownSec: number;
  nextEnemyId: number;
  enemiesDefeated: number;
  status: MissionStatus;
}

export const MISSION_CONFIG = {
  durationSec: 120,
  initialSpawnIntervalSec: 3.4,
  minSpawnIntervalSec: 0.9,
  maxActiveEnemies: 14,
  spawnOffscreenOffsetPx: 40,
  earlyPhaseEndRatio: 0.3,
  midPhaseEndRatio: 0.65,
} as const;

const EARLY_ENEMY_POOL: readonly EnemyType[] = [
  "orc-grunt",
  "orc-grunt",
  "forest-spider",
  "forest-spider",
  "cave-troll",
];
const MID_ENEMY_POOL: readonly EnemyType[] = [
  "orc-grunt",
  "orc-grunt",
  "orc-berserker",
  "orc-berserker",
  "forest-spider",
  "forest-spider",
  "venom-spider",
  "venom-spider",
  "cave-troll",
];
const LATE_ENEMY_POOL: readonly EnemyType[] = [
  "orc-grunt",
  "orc-grunt",
  "orc-berserker",
  "orc-berserker",
  "orc-berserker",
  "forest-spider",
  "forest-spider",
  "venom-spider",
  "venom-spider",
  "cave-troll",
  "moss-troll",
];

/** Creates the initial active mission state with a full countdown clock. */
export function createInitialMissionState(): MissionState {
  return {
    elapsedSec: 0,
    remainingSec: MISSION_CONFIG.durationSec,
    spawnCooldownSec: MISSION_CONFIG.initialSpawnIntervalSec * 0.6,
    nextEnemyId: 1,
    enemiesDefeated: 0,
    status: "active",
  };
}

/** Returns normalized mission progress in `[0, 1]`. */
export function getMissionProgress(state: MissionState): number {
  if (MISSION_CONFIG.durationSec <= 0) return 1;
  return limitToRange(state.elapsedSec / MISSION_CONFIG.durationSec, 0, 1);
}

/**
 * Returns the delay in seconds between enemy spawns for normalized `progress` in `[0, 1]`,
 * tightening steadily as the mission intensifies.
 */
export function getCurrentSpawnIntervalSec(progress: number): number {
  return interpolateBetween(
    MISSION_CONFIG.initialSpawnIntervalSec,
    MISSION_CONFIG.minSpawnIntervalSec,
    limitToRange(progress, 0, 1),
  );
}

/** Returns the enemy roster eligible to spawn at normalized mission `progress`. */
export function getEnemyPoolForProgress(
  progress: number,
): readonly EnemyType[] {
  const boundedProgress = limitToRange(progress, 0, 1);
  if (boundedProgress < MISSION_CONFIG.earlyPhaseEndRatio) {
    return EARLY_ENEMY_POOL;
  }
  if (boundedProgress < MISSION_CONFIG.midPhaseEndRatio) {
    return MID_ENEMY_POOL;
  }
  return LATE_ENEMY_POOL;
}

/**
 * Advances the mission clock and enemy spawn timer by `deltaTimeSec`.
 * Emits a `spawnType` when a new enemy should enter from the right edge of the stage.
 */
export function stepMission(
  state: MissionState,
  deltaTimeSec: number,
  activeEnemyCount: number,
  isPlayerAlive: boolean,
  randomIntFn: (min: number, max: number) => number = getRandomInt,
  allowTimerVictory: boolean = true,
): { state: MissionState; spawnType: EnemyType | null } {
  if (state.status !== "active") {
    return { state, spawnType: null };
  }

  if (!isPlayerAlive) {
    return {
      state: { ...state, status: "defeated" },
      spawnType: null,
    };
  }

  const nextElapsedSec = allowTimerVictory
    ? Math.min(MISSION_CONFIG.durationSec, state.elapsedSec + deltaTimeSec)
    : state.elapsedSec + deltaTimeSec;
  const nextRemainingSec = Math.max(
    0,
    MISSION_CONFIG.durationSec - nextElapsedSec,
  );

  if (allowTimerVictory && nextRemainingSec <= 0) {
    return {
      state: {
        ...state,
        elapsedSec: nextElapsedSec,
        remainingSec: 0,
        status: "victory",
      },
      spawnType: null,
    };
  }

  const nextCooldownSec = state.spawnCooldownSec - deltaTimeSec;
  if (
    nextCooldownSec <= 0 &&
    activeEnemyCount < MISSION_CONFIG.maxActiveEnemies
  ) {
    const progress = nextElapsedSec / MISSION_CONFIG.durationSec;
    const pool = getEnemyPoolForProgress(progress);
    const chosenIndex = randomIntFn(0, pool.length);
    const spawnType = pool[chosenIndex] ?? pool[0]!;

    return {
      state: {
        ...state,
        elapsedSec: nextElapsedSec,
        remainingSec: nextRemainingSec,
        spawnCooldownSec: getCurrentSpawnIntervalSec(progress),
        nextEnemyId: state.nextEnemyId + 1,
      },
      spawnType,
    };
  }

  return {
    state: {
      ...state,
      elapsedSec: nextElapsedSec,
      remainingSec: nextRemainingSec,
      spawnCooldownSec: Math.max(0, nextCooldownSec),
    },
    spawnType: null,
  };
}

/** Formats remaining mission seconds as `M:SS` (e.g. `"2:00"`, `"0:45"`). */
export function formatMissionClock(remainingSec: number): string {
  const wholeSeconds = Math.max(0, Math.ceil(remainingSec));
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
