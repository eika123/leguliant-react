import {
  ELF_ARCHER_RIG,
  getArcherFrontShoulder,
} from "../canvas/archer-renderer";
import { limitToRange } from "../math";
import { calculateAimAngle, getArcherPositionY } from "./combat-simulation";
import {
  RAM_CREW_CONFIG,
  createEnemy,
  createInitialEnemies,
  getEnemyCenterX,
  type Enemy,
} from "./enemies";
import { INITIAL_ARCHER_X_PX } from "./movement";

export type LevelId = "wall-defense" | "field-skirmish";

export interface AllyArcherAppearance {
  id: string;
  name: string;
  x: number;
  fireIntervalSec: number;
  drawDurationSec: number;
  shotPower: number;
  /** CSS Canvas filter tinting the body/tunic sprite to distinguish fellow elves from Legolas. */
  bodyFilter: string;
  /** CSS Canvas filter tinting the hair sprite (e.g. auburn or silver). */
  hairFilter: string;
  /** CSS Canvas filter tinting the cloak sprite. */
  cloakFilter: string;
}

export interface AllyArcherState extends AllyArcherAppearance {
  y: number;
  aimAngleRad: number;
  isCharging: boolean;
  power: number;
  cooldownSec: number;
  drawElapsedSec: number;
}

export interface AllyFiredShot {
  allyId: string;
  x: number;
  y: number;
  aimAngleRad: number;
  power: number;
}

export interface LevelConfig {
  id: LevelId;
  order: number;
  title: string;
  subtitle: string;
  description: string;
  isWallLevel: boolean;
  wallWidthPx: number;
  wallHeightPx: number;
  gateDangerBufferPx: number;
  initialArcherX: number;
  hasGroundBuffs: boolean;
  allies: readonly AllyArcherAppearance[];
}

export const WALL_DEFENSE_ALLIES: readonly AllyArcherAppearance[] = [
  {
    id: "ally-haldir",
    name: "Haldir",
    x: 10,
    fireIntervalSec: 1.45,
    drawDurationSec: 0.68,
    shotPower: 0.88,
    bodyFilter: "hue-rotate(38deg) saturate(0.95) brightness(0.95)",
    hairFilter: "hue-rotate(-32deg) saturate(1.25) brightness(0.9)",
    cloakFilter: "hue-rotate(35deg) brightness(0.9)",
  },
  {
    id: "ally-rumil",
    name: "Rúmil",
    x: 56,
    fireIntervalSec: 1.65,
    drawDurationSec: 0.72,
    shotPower: 0.84,
    bodyFilter: "hue-rotate(85deg) saturate(0.75) brightness(0.92)",
    hairFilter: "saturate(0.15) brightness(1.28)",
    cloakFilter: "hue-rotate(80deg) saturate(0.8)",
  },
  {
    id: "ally-orophin",
    name: "Orophin",
    x: 102,
    fireIntervalSec: 1.8,
    drawDurationSec: 0.75,
    shotPower: 0.8,
    bodyFilter: "hue-rotate(-18deg) saturate(0.85) brightness(0.9)",
    hairFilter: "hue-rotate(15deg) saturate(1.1) brightness(1.1)",
    cloakFilter: "hue-rotate(-25deg) brightness(0.88)",
  },
  {
    id: "ally-tauriel",
    name: "Tauriel",
    x: 196,
    fireIntervalSec: 1.55,
    drawDurationSec: 0.65,
    shotPower: 0.86,
    bodyFilter: "hue-rotate(145deg) saturate(0.8) brightness(0.94)",
    hairFilter: "hue-rotate(-48deg) saturate(1.45) brightness(0.95)",
    cloakFilter: "hue-rotate(140deg) saturate(0.85) brightness(0.9)",
  },
];

export const LEVEL_CONFIGS: Record<LevelId, LevelConfig> = {
  "wall-defense": {
    id: "wall-defense",
    order: 1,
    title: "Level 1: Defense of the Gate",
    subtitle: "Intro — Battlement Siege",
    description:
      "Stand atop the fortress wall beside fellow elven archers. Take down the trolls pushing the battering ram or destroy the ram before it reaches the gate!",
    isWallLevel: true,
    wallWidthPx: 250,
    wallHeightPx: 190,
    gateDangerBufferPx: 26,
    initialArcherX: 152,
    hasGroundBuffs: false,
    allies: WALL_DEFENSE_ALLIES,
  },
  "field-skirmish": {
    id: "field-skirmish",
    order: 2,
    title: "Level 2: Open Field Skirmish",
    subtitle: "2-Minute Survival",
    description:
      "Hold the forest clearing against escalating waves of orcs, spiders, and trolls. Collect buffs and use twin blades (F) in close quarters.",
    isWallLevel: false,
    wallWidthPx: 0,
    wallHeightPx: 0,
    gateDangerBufferPx: 0,
    initialArcherX: INITIAL_ARCHER_X_PX,
    hasGroundBuffs: true,
    allies: [],
  },
};

export const LEVEL_LIST: readonly LevelConfig[] = [
  LEVEL_CONFIGS["wall-defense"],
  LEVEL_CONFIGS["field-skirmish"],
];

/** Returns the Y coordinate of the fortress wall top surface, or `groundY` for open-field levels. */
export function getArcherFloorY(level: LevelConfig, groundY: number): number {
  return level.isWallLevel ? groundY - level.wallHeightPx : groundY;
}

/** Returns the horizontal `[minX, maxX]` movement bounds for Legolas on the given level. */
export function getArcherHorizontalBounds(
  level: LevelConfig,
  stageWidthPx: number,
  rigWidthPx: number,
): { minX: number; maxX: number } {
  if (level.isWallLevel) {
    return {
      minX: 8,
      maxX: Math.max(8, level.wallWidthPx - rigWidthPx + 14),
    };
  }
  return {
    minX: 0,
    maxX: Math.max(0, stageWidthPx - 140),
  };
}

/** Creates the initial fellow elven archers positioned atop the fortress wall. */
export function createInitialAllies(
  level: LevelConfig,
  groundY: number,
): AllyArcherState[] {
  const floorY = getArcherFloorY(level, groundY);
  const allyY = getArcherPositionY(floorY, ELF_ARCHER_RIG.height);

  return level.allies.map((ally, index) => ({
    ...ally,
    y: allyY,
    aimAngleRad: 0.28,
    isCharging: false,
    power: 0,
    cooldownSec: 0.9 + index * 0.8,
    drawElapsedSec: 0,
  }));
}

const RAM_WAVE_SPACING_PX = 280;
const EXTRA_WAVE_TROLLS = 2;

/** Seconds between each wall-defense wave (wave 1 starts at 0s). */
export const WALL_DEFENSE_WAVE_INTERVAL_SEC = 28;

/** Number of battering rams spawned in each wave of wall defense. */
export const WALL_DEFENSE_RAM_WAVES = [1, 2, 4, 4] as const;

function createBatteringRamSquad(
  prefix: string,
  ramX: number,
  groundY: number,
): Enemy[] {
  const ram = createEnemy(`${prefix}-ram`, "battering-ram", ramX, groundY);
  const pusherOne: Enemy = {
    ...createEnemy(
      `${prefix}-pusher-1`,
      "cave-troll",
      ramX + (RAM_CREW_CONFIG.slotOffsetsPx[0] ?? 152),
      groundY,
    ),
    pushedRamId: ram.id,
    ramPushSlotIndex: 0,
  };
  const pusherTwo: Enemy = {
    ...createEnemy(
      `${prefix}-pusher-2`,
      "cave-troll",
      ramX + (RAM_CREW_CONFIG.slotOffsetsPx[1] ?? 206),
      groundY,
    ),
    pushedRamId: ram.id,
    ramPushSlotIndex: 1,
  };

  return [pusherOne, pusherTwo, ram];
}

/** Spawns the battering ram squads and escorts for a given wall-defense wave index. */
export function createWallDefenseWaveEnemies(
  waveIndex: number,
  stageWidthPx: number,
  groundY: number,
): Enemy[] {
  const ramCount = WALL_DEFENSE_RAM_WAVES[waveIndex] ?? 0;
  if (ramCount <= 0) {
    return [];
  }

  const firstRamX = stageWidthPx - 360;
  const waveEnemies: Enemy[] = [];

  for (let index = 0; index < ramCount; index++) {
    const ramX = firstRamX + index * RAM_WAVE_SPACING_PX;
    waveEnemies.push(
      ...createBatteringRamSquad(
        `wave-${waveIndex + 1}-siege-${index + 1}`,
        ramX,
        groundY,
      ),
    );
  }

  waveEnemies.push(
    createEnemy(
      `wave-${waveIndex + 1}-escort-orc-1`,
      "orc-grunt",
      firstRamX - 85,
      groundY,
    ),
    createEnemy(
      `wave-${waveIndex + 1}-escort-orc-2`,
      "orc-grunt",
      firstRamX - 165,
      groundY,
    ),
  );

  for (let trollIndex = 0; trollIndex < EXTRA_WAVE_TROLLS; trollIndex++) {
    const trollX = firstRamX + ramCount * RAM_WAVE_SPACING_PX + trollIndex * 90;
    waveEnemies.push(
      createEnemy(
        `wave-${waveIndex + 1}-extra-troll-${trollIndex + 1}`,
        "cave-troll",
        trollX,
        groundY,
      ),
    );
  }

  return waveEnemies;
}

/** Spawns the starting enemies for the chosen level. */
export function createLevelEnemies(
  level: LevelConfig,
  stageWidthPx: number,
  groundY: number,
): Enemy[] {
  if (level.id === "wall-defense") {
    return createWallDefenseWaveEnemies(0, stageWidthPx, groundY);
  }
  return createInitialEnemies(stageWidthPx, groundY);
}

/** Returns `true` if any living battering ram has entered the forbidden zone near the wall. */
export function hasBatteringRamBreachedWall(
  enemies: readonly Enemy[],
  level: LevelConfig,
): boolean {
  if (!level.isWallLevel) return false;
  const breachX = level.wallWidthPx + level.gateDangerBufferPx;
  return enemies.some(
    (enemy) =>
      enemy.type === "battering-ram" &&
      enemy.state !== "dead" &&
      enemy.x <= breachX,
  );
}

/** Returns `true` when the siege battering ram has been destroyed in a wall-defense level. */
export function isBatteringRamDestroyed(
  enemies: readonly Enemy[],
  level: LevelConfig,
): boolean {
  if (!level.isWallLevel) return false;
  return !enemies.some(
    (enemy) => enemy.type === "battering-ram" && enemy.state !== "dead",
  );
}

/**
 * Advances fellow elven archers on the wall: aims toward the battering ram
 * (or closest living enemy), animates their bow draw, and emits fired shots.
 */
export function stepAllyArchers(
  allies: readonly AllyArcherState[],
  enemies: readonly Enemy[],
  deltaTimeSec: number,
): { allies: AllyArcherState[]; firedShots: AllyFiredShot[] } {
  if (allies.length === 0) {
    return { allies: [], firedShots: [] };
  }

  const livingEnemies = enemies.filter((enemy) => enemy.state !== "dead");
  const primaryTarget =
    livingEnemies.find(
      (enemy) =>
        enemy.pushedRamId !== undefined &&
        livingEnemies.some((candidate) => candidate.id === enemy.pushedRamId),
    ) ??
    livingEnemies.find((enemy) => enemy.type === "battering-ram") ??
    [...livingEnemies].sort((a, b) => a.x - b.x)[0] ??
    null;

  const firedShots: AllyFiredShot[] = [];
  const nextAllies = allies.map((ally) => {
    if (!primaryTarget) {
      return { ...ally, isCharging: false, power: 0, drawElapsedSec: 0 };
    }

    const frontShoulder = getArcherFrontShoulder(
      ally.x,
      ally.y,
      ELF_ARCHER_RIG,
      1,
    );
    const targetPoint = {
      x: getEnemyCenterX(primaryTarget),
      // Aim slightly high to compensate for arrow gravity arc from the wall
      y: primaryTarget.y - 24,
    };
    const aimAngleRad = calculateAimAngle(frontShoulder, targetPoint);

    if (ally.isCharging) {
      const nextDrawElapsed = ally.drawElapsedSec + deltaTimeSec;
      const drawRatio = limitToRange(
        nextDrawElapsed / ally.drawDurationSec,
        0,
        1,
      );

      if (nextDrawElapsed >= ally.drawDurationSec) {
        firedShots.push({
          allyId: ally.id,
          x: ally.x,
          y: ally.y,
          aimAngleRad,
          power: ally.shotPower,
        });
        return {
          ...ally,
          aimAngleRad,
          isCharging: false,
          power: 0,
          drawElapsedSec: 0,
          cooldownSec: ally.fireIntervalSec,
        };
      }

      return {
        ...ally,
        aimAngleRad,
        power: drawRatio * ally.shotPower,
        drawElapsedSec: nextDrawElapsed,
      };
    }

    const nextCooldown = Math.max(0, ally.cooldownSec - deltaTimeSec);
    if (nextCooldown <= 0) {
      return {
        ...ally,
        aimAngleRad,
        isCharging: true,
        power: 0,
        drawElapsedSec: 0,
        cooldownSec: 0,
      };
    }

    return {
      ...ally,
      aimAngleRad,
      cooldownSec: nextCooldown,
    };
  });

  return { allies: nextAllies, firedShots };
}
