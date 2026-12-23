import { getRandomInt, interpolateBetween } from "../math";
import {
  FIGURE_HITBOX_RATIOS,
  getFigureHitboxes,
  type ArrowHitEvent,
  type FigureHitboxRatios,
  type FigureHitboxes,
  type HitZone,
} from "./combat-simulation";

export type EnemyType =
  | "orc-grunt"
  | "orc-berserker"
  | "cave-troll"
  | "moss-troll"
  | "forest-spider"
  | "venom-spider"
  | "battering-ram";

export type EnemyState = "running" | "attacking" | "dead";

export interface EnemyDefinition {
  type: EnemyType;
  label: string;
  widthPx: number;
  heightPx: number;
  groundOverlapPx: number;
  maxHp: number;
  moveSpeedPxPerSec: number;
  stopDistancePx: number;
  strideLengthPx: number;
  attackDamage: number;
  attackDurationSec: number;
  attackCooldownSec: number;
  isWoodenStructure?: boolean;
  hitboxRatios: FigureHitboxRatios;
}

export interface Enemy {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  walkPhase: number;
  state: EnemyState;
  isSwinging: boolean;
  attackElapsedSec: number;
  attackCooldownRemainingSec: number;
  hasDealtAttackDamage: boolean;
  deathElapsedSec: number;
  /** Optional ID of a battering ram this enemy is actively pushing. */
  pushedRamId?: string;
  /** Rear crew slot index determining where this pusher stands behind the ram. */
  ramPushSlotIndex?: number;
  /** Active fire state (for wooden structures ignited by fire arrows). */
  isBurning?: boolean;
  burnRemainingSec?: number;
  burnDamageBuffer?: number;
}

export interface AppliedArrowHit {
  targetId: string;
  damage: number;
  isCrit: boolean;
  isFire?: boolean;
  isImmune?: boolean;
  x: number;
  y: number;
}

const ENEMY_ATTACK_HIT_TRIGGER_PROGRESS = 0.45;
export const ENEMY_DEATH_DURATION_SEC = 0.65;

const SPIDER_HITBOX_RATIOS: FigureHitboxRatios = {
  headWidth: 0.28,
  headHeight: 0.34,
  headCenterBiasX: 0.32,
  headTopOffset: 0.38,
  bodyWidth: 0.56,
  bodyCenterBiasX: 0.58,
};

const RAM_HITBOX_RATIOS: FigureHitboxRatios = {
  headWidth: 0.22,
  headHeight: 0.24,
  headCenterBiasX: 0.08,
  headTopOffset: 0.45,
  bodyWidth: 0.72,
  bodyCenterBiasX: 0.52,
};

export const ENEMY_DEFINITIONS: Record<EnemyType, EnemyDefinition> = {
  "orc-grunt": {
    type: "orc-grunt",
    label: "Orc Grunt",
    widthPx: 102,
    heightPx: 112,
    groundOverlapPx: 8,
    maxHp: 100,
    moveSpeedPxPerSec: 65,
    stopDistancePx: 54,
    strideLengthPx: 76,
    attackDamage: 12,
    attackDurationSec: 0.36,
    attackCooldownSec: 1.15,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "orc-berserker": {
    type: "orc-berserker",
    label: "Orc Berserker",
    widthPx: 92,
    heightPx: 115,
    groundOverlapPx: 8,
    maxHp: 120,
    moveSpeedPxPerSec: 85,
    stopDistancePx: 54,
    strideLengthPx: 78,
    attackDamage: 18,
    attackDurationSec: 0.3,
    attackCooldownSec: 0.9,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "cave-troll": {
    type: "cave-troll",
    label: "Cave Troll",
    widthPx: 128,
    heightPx: 160,
    groundOverlapPx: 10,
    maxHp: 220,
    moveSpeedPxPerSec: 40,
    stopDistancePx: 66,
    strideLengthPx: 104,
    attackDamage: 24,
    attackDurationSec: 0.5,
    attackCooldownSec: 1.65,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "moss-troll": {
    type: "moss-troll",
    label: "Moss Troll",
    widthPx: 128,
    heightPx: 160,
    groundOverlapPx: 10,
    maxHp: 240,
    moveSpeedPxPerSec: 36,
    stopDistancePx: 66,
    strideLengthPx: 104,
    attackDamage: 26,
    attackDurationSec: 0.52,
    attackCooldownSec: 1.75,
    hitboxRatios: FIGURE_HITBOX_RATIOS,
  },
  "forest-spider": {
    type: "forest-spider",
    label: "Forest Spider",
    widthPx: 96,
    heightPx: 72,
    groundOverlapPx: 6,
    maxHp: 60,
    moveSpeedPxPerSec: 95,
    stopDistancePx: 48,
    strideLengthPx: 64,
    attackDamage: 8,
    attackDurationSec: 0.25,
    attackCooldownSec: 0.85,
    hitboxRatios: SPIDER_HITBOX_RATIOS,
  },
  "venom-spider": {
    type: "venom-spider",
    label: "Venom Spider",
    widthPx: 96,
    heightPx: 72,
    groundOverlapPx: 6,
    maxHp: 75,
    moveSpeedPxPerSec: 105,
    stopDistancePx: 48,
    strideLengthPx: 64,
    attackDamage: 11,
    attackDurationSec: 0.24,
    attackCooldownSec: 0.8,
    hitboxRatios: SPIDER_HITBOX_RATIOS,
  },
  "battering-ram": {
    type: "battering-ram",
    label: "Battering Ram",
    widthPx: 190,
    heightPx: 120,
    groundOverlapPx: 6,
    maxHp: 1000,
    moveSpeedPxPerSec: 0,
    stopDistancePx: 12,
    strideLengthPx: 120,
    attackDamage: 100,
    attackDurationSec: 0.8,
    attackCooldownSec: 1.5,
    isWoodenStructure: true,
    hitboxRatios: RAM_HITBOX_RATIOS,
  },
};

export const FIRE_ARROW_CONFIG = {
  /** Probability `[0, 1]` that a fire arrow ignites a wooden structure on hit. */
  ignitionChance: 0.25,
  burnDurationSec: 6,
  burnDamagePerSec: 18,
  /** Direct impact bonus multiplier for fire arrows. */
  impactDamageMultiplier: 1.25,
} as const;

export const ARROW_DAMAGE_CONFIG = {
  minBodyDamage: 15,
  maxBodyDamage: 60,
  headshotMultiplier: 2,
} as const;

export const RAM_CREW_CONFIG = {
  /** Speed contributed to a battering ram by each living pushing troll. */
  speedPerPusherPxPerSec: 12,
  /** Horizontal offsets from `ram.x` placing trolls directly behind the ram's rear beam. */
  slotOffsetsPx: [152, 206] as readonly number[],
  /** How close an unassigned troll must pass to an open ram slot to notice it. */
  pickupDistancePx: 90,
  /** Probability per second that a nearby unassigned troll picks up an idle ram slot. */
  pickupChancePerSec: 0.45,
} as const;

function isTrollType(type: EnemyType): boolean {
  return type === "cave-troll" || type === "moss-troll";
}

export const INITIAL_SPAWN_RANGE_CONFIG = {
  minStageWidthRatio: 5 / 7,
  maxStageWidthRatio: 1,
} as const;

/** Creates a living enemy instance positioned with its feet resting on `groundY`. */
export function createEnemy(
  id: string,
  type: EnemyType,
  x: number,
  groundY: number,
): Enemy {
  const definition = ENEMY_DEFINITIONS[type];
  return {
    id,
    type,
    x,
    y: groundY - definition.heightPx + definition.groundOverlapPx,
    hp: definition.maxHp,
    maxHp: definition.maxHp,
    walkPhase: 0,
    state: "running",
    isSwinging: false,
    attackElapsedSec: 0,
    attackCooldownRemainingSec: 0,
    hasDealtAttackDamage: false,
    deathElapsedSec: 0,
  };
}

/**
 * Spawns the initial orc grunt and cave troll on the right side of the stage,
 * bounded so their sprites start visible inside `stageWidthPx`.
 */
export function createInitialEnemies(
  stageWidthPx: number,
  groundY: number,
  randomIntFn: (min: number, max: number) => number = getRandomInt,
): Enemy[] {
  const initialTypes: readonly { id: string; type: EnemyType }[] = [
    { id: "initial-orc-grunt", type: "orc-grunt" },
    { id: "initial-troll", type: "cave-troll" },
  ];

  return initialTypes.map(({ id, type }) => {
    const definition = ENEMY_DEFINITIONS[type];
    const maxSpawnX = Math.max(
      0,
      stageWidthPx * INITIAL_SPAWN_RANGE_CONFIG.maxStageWidthRatio -
        definition.widthPx,
    );
    const minSpawnX = Math.min(
      maxSpawnX,
      stageWidthPx * INITIAL_SPAWN_RANGE_CONFIG.minStageWidthRatio,
    );
    const spawnX = randomIntFn(
      Math.floor(minSpawnX),
      Math.floor(maxSpawnX) + 1,
    );
    return createEnemy(id, type, spawnX, groundY);
  });
}

/** Returns the horizontal center X coordinate of an enemy sprite. */
export function getEnemyCenterX(enemy: Enemy): number {
  return enemy.x + ENEMY_DEFINITIONS[enemy.type].widthPx / 2;
}

/** Computes head and body collision rectangles using the enemy type's hitbox ratios. */
export function getEnemyHitboxes(
  enemy: Enemy,
  _groundY: number,
): FigureHitboxes {
  const definition = ENEMY_DEFINITIONS[enemy.type];
  const enemyFeetY = enemy.y + definition.heightPx - definition.groundOverlapPx;
  return getFigureHitboxes(
    enemy.x,
    enemy.y,
    definition.widthPx,
    definition.heightPx,
    enemyFeetY,
    definition.hitboxRatios,
  );
}

/**
 * Advances a single enemy toward `archerCenterX`, stopping at `stopDistancePx`
 * and switching to `"attacking"` without overshooting the player.
 */
export function stepEnemy(
  enemy: Enemy,
  archerCenterX: number,
  deltaTimeSec: number,
): Enemy {
  if (enemy.state === "dead") {
    return {
      ...enemy,
      deathElapsedSec: enemy.deathElapsedSec + deltaTimeSec,
    };
  }

  const definition = ENEMY_DEFINITIONS[enemy.type];
  const enemyCenterX = getEnemyCenterX(enemy);
  const horizontalGapPx = enemyCenterX - archerCenterX;
  const distanceToStopPx =
    Math.abs(horizontalGapPx) - definition.stopDistancePx;
  const nextCooldownSec = Math.max(
    0,
    enemy.attackCooldownRemainingSec - deltaTimeSec,
  );

  if (distanceToStopPx <= 0) {
    if (!enemy.isSwinging && nextCooldownSec <= 0) {
      return {
        ...enemy,
        state: "attacking",
        walkPhase: 0,
        isSwinging: true,
        attackElapsedSec: 0,
        attackCooldownRemainingSec: definition.attackCooldownSec,
        hasDealtAttackDamage: false,
      };
    }

    if (enemy.isSwinging) {
      const nextElapsedSec = enemy.attackElapsedSec + deltaTimeSec;
      const isFinished = nextElapsedSec >= definition.attackDurationSec;
      return {
        ...enemy,
        state: "attacking",
        walkPhase: 0,
        isSwinging: !isFinished,
        attackElapsedSec: isFinished ? 0 : nextElapsedSec,
        attackCooldownRemainingSec: nextCooldownSec,
        hasDealtAttackDamage: isFinished ? false : enemy.hasDealtAttackDamage,
      };
    }

    return {
      ...enemy,
      state: "attacking",
      walkPhase: 0,
      attackCooldownRemainingSec: nextCooldownSec,
    };
  }

  const direction = horizontalGapPx > 0 ? -1 : 1;
  const maxStepPx = definition.moveSpeedPxPerSec * deltaTimeSec;
  const stepDistancePx = Math.min(distanceToStopPx, maxStepPx);
  const hasReachedStop = stepDistancePx >= distanceToStopPx;

  return {
    ...enemy,
    x: enemy.x + direction * stepDistancePx,
    walkPhase: hasReachedStop
      ? 0
      : (enemy.walkPhase + stepDistancePx / definition.strideLengthPx) % 1,
    state: hasReachedStop ? "attacking" : "running",
    isSwinging: false,
    attackElapsedSec: 0,
    attackCooldownRemainingSec: nextCooldownSec,
    hasDealtAttackDamage: false,
  };
}

/** Counts living enemies currently assigned to push the specified battering ram. */
export function getRamPusherCount(
  enemies: readonly Enemy[],
  ramId: string,
): number {
  let count = 0;
  for (const enemy of enemies) {
    if (enemy.state !== "dead" && enemy.pushedRamId === ramId) {
      count += 1;
    }
  }
  return count;
}

/**
 * Advances all enemies toward `archerCenterX` by `deltaTimeSec` and collects
 * any melee damage dealt to the player when an enemy swing reaches its hit frame.
 * Battering rams only move while living trolls are pushing them.
 */
export function stepEnemies(
  enemies: readonly Enemy[],
  archerCenterX: number,
  deltaTimeSec: number,
  randomFn: () => number = Math.random,
): { enemies: Enemy[]; playerDamage: number } {
  const livingRamsById = new Map<string, Enemy>();
  const pusherCountsByRamId = new Map<string, number>();
  const occupiedSlotsByRamId = new Map<string, Set<number>>();

  for (const enemy of enemies) {
    if (enemy.state === "dead") continue;
    if (enemy.type === "battering-ram") {
      livingRamsById.set(enemy.id, enemy);
      occupiedSlotsByRamId.set(enemy.id, new Set<number>());
    }
  }
  for (const enemy of enemies) {
    if (
      enemy.state !== "dead" &&
      enemy.pushedRamId !== undefined &&
      livingRamsById.has(enemy.pushedRamId)
    ) {
      pusherCountsByRamId.set(
        enemy.pushedRamId,
        (pusherCountsByRamId.get(enemy.pushedRamId) ?? 0) + 1,
      );
      occupiedSlotsByRamId
        .get(enemy.pushedRamId)
        ?.add(enemy.ramPushSlotIndex ?? 0);
    }
  }

  // First advance battering rams based solely on how many living trolls push them.
  const nextRamsById = new Map<string, { ram: Enemy; movedPx: number }>();
  let playerDamage = 0;
  const nextEnemies: Enemy[] = [];

  for (const enemy of enemies) {
    if (enemy.type !== "battering-ram") continue;

    if (enemy.state === "dead") {
      const nextDeathElapsed = enemy.deathElapsedSec + deltaTimeSec;
      if (nextDeathElapsed < ENEMY_DEATH_DURATION_SEC) {
        nextEnemies.push({ ...enemy, deathElapsedSec: nextDeathElapsed });
      }
      continue;
    }

    const definition = ENEMY_DEFINITIONS[enemy.type];
    const pusherCount = pusherCountsByRamId.get(enemy.id) ?? 0;
    const ramSpeedPxPerSec =
      pusherCount * RAM_CREW_CONFIG.speedPerPusherPxPerSec;
    const enemyCenterX = getEnemyCenterX(enemy);
    const horizontalGapPx = enemyCenterX - archerCenterX;
    const distanceToStopPx =
      Math.abs(horizontalGapPx) - definition.stopDistancePx;

    if (distanceToStopPx <= 0 || ramSpeedPxPerSec <= 0) {
      const stoppedRam: Enemy = {
        ...enemy,
        state: distanceToStopPx <= 0 ? "attacking" : "running",
        walkPhase: 0,
      };
      nextRamsById.set(enemy.id, { ram: stoppedRam, movedPx: 0 });
      nextEnemies.push(stoppedRam);
      continue;
    }

    const direction = horizontalGapPx > 0 ? -1 : 1;
    const movedPx = Math.min(distanceToStopPx, ramSpeedPxPerSec * deltaTimeSec);
    const movedRam: Enemy = {
      ...enemy,
      x: enemy.x + direction * movedPx,
      walkPhase: (enemy.walkPhase + movedPx / definition.strideLengthPx) % 1,
      state: "running",
    };
    nextRamsById.set(enemy.id, { ram: movedRam, movedPx });
    nextEnemies.push(movedRam);
  }

  for (const enemy of enemies) {
    if (enemy.type === "battering-ram") continue;

    if (enemy.state === "dead") {
      const nextDeathElapsed = enemy.deathElapsedSec + deltaTimeSec;
      if (nextDeathElapsed < ENEMY_DEATH_DURATION_SEC) {
        nextEnemies.push({ ...enemy, deathElapsedSec: nextDeathElapsed });
      }
      continue;
    }

    // Keep assigned pusher trolls locked behind their battering ram while it exists.
    if (enemy.pushedRamId !== undefined) {
      const ramUpdate = nextRamsById.get(enemy.pushedRamId);
      if (ramUpdate) {
        const definition = ENEMY_DEFINITIONS[enemy.type];
        const slotIndex = enemy.ramPushSlotIndex ?? 0;
        const slotOffsetPx =
          RAM_CREW_CONFIG.slotOffsetsPx[slotIndex] ??
          RAM_CREW_CONFIG.slotOffsetsPx[0]!;
        const isRamMoving = ramUpdate.movedPx > 0;
        nextEnemies.push({
          ...enemy,
          x: ramUpdate.ram.x + slotOffsetPx,
          state: isRamMoving ? "running" : "attacking",
          walkPhase: isRamMoving
            ? (enemy.walkPhase +
                ramUpdate.movedPx / definition.strideLengthPx) %
              1
            : 0,
        });
        continue;
      }

      // Ram was destroyed — release the troll to charge on foot.
      const releasedTroll: Enemy = {
        ...enemy,
        pushedRamId: undefined,
        ramPushSlotIndex: undefined,
      };
      const stepped = stepEnemy(releasedTroll, archerCenterX, deltaTimeSec);
      nextEnemies.push(stepped);
      continue;
    }

    // Passing unassigned trolls have a chance to pick up an open slot on a nearby battering ram.
    if (isTrollType(enemy.type)) {
      let pickedUpSlot: {
        ramId: string;
        slotIndex: number;
        ramX: number;
        slotOffsetPx: number;
        isRamMoving: boolean;
        movedPx: number;
      } | null = null;

      for (const [ramId, ramUpdate] of nextRamsById.entries()) {
        if (ramUpdate.ram.state === "dead") continue;
        const occupiedSlots = occupiedSlotsByRamId.get(ramId);
        if (!occupiedSlots) continue;

        for (
          let slotIndex = 0;
          slotIndex < RAM_CREW_CONFIG.slotOffsetsPx.length;
          slotIndex++
        ) {
          if (occupiedSlots.has(slotIndex)) continue;
          const slotOffsetPx = RAM_CREW_CONFIG.slotOffsetsPx[slotIndex]!;
          const slotX = ramUpdate.ram.x + slotOffsetPx;
          if (Math.abs(enemy.x - slotX) <= RAM_CREW_CONFIG.pickupDistancePx) {
            if (
              randomFn() <
              RAM_CREW_CONFIG.pickupChancePerSec * deltaTimeSec
            ) {
              occupiedSlots.add(slotIndex);
              pickedUpSlot = {
                ramId,
                slotIndex,
                ramX: ramUpdate.ram.x,
                slotOffsetPx,
                isRamMoving: ramUpdate.movedPx > 0,
                movedPx: ramUpdate.movedPx,
              };
            }
            break;
          }
        }
        if (pickedUpSlot) break;
      }

      if (pickedUpSlot) {
        const definition = ENEMY_DEFINITIONS[enemy.type];
        nextEnemies.push({
          ...enemy,
          pushedRamId: pickedUpSlot.ramId,
          ramPushSlotIndex: pickedUpSlot.slotIndex,
          x: pickedUpSlot.ramX + pickedUpSlot.slotOffsetPx,
          state: pickedUpSlot.isRamMoving ? "running" : "attacking",
          walkPhase: pickedUpSlot.isRamMoving
            ? (enemy.walkPhase +
                pickedUpSlot.movedPx / definition.strideLengthPx) %
              1
            : 0,
        });
        continue;
      }
    }

    const stepped = stepEnemy(enemy, archerCenterX, deltaTimeSec);
    if (!stepped.isSwinging || stepped.hasDealtAttackDamage) {
      nextEnemies.push(stepped);
      continue;
    }

    const definition = ENEMY_DEFINITIONS[stepped.type];
    const hitTriggerSec =
      definition.attackDurationSec * ENEMY_ATTACK_HIT_TRIGGER_PROGRESS;
    if (stepped.attackElapsedSec >= hitTriggerSec) {
      playerDamage += definition.attackDamage;
      nextEnemies.push({ ...stepped, hasDealtAttackDamage: true });
      continue;
    }

    nextEnemies.push(stepped);
  }

  return { enemies: nextEnemies, playerDamage };
}

/** Calculates integer arrow damage from normalized `impactPower` and struck `hitZone`. */
export function calculateArrowDamage(
  impactPower: number,
  hitZone: HitZone,
): number {
  const baseDamage = interpolateBetween(
    ARROW_DAMAGE_CONFIG.minBodyDamage,
    ARROW_DAMAGE_CONFIG.maxBodyDamage,
    impactPower,
  );
  const zoneMultiplier =
    hitZone === "head" ? ARROW_DAMAGE_CONFIG.headshotMultiplier : 1;
  return Math.round(baseDamage * zoneMultiplier);
}

/**
 * Applies burning damage-over-time to any ignited enemies, emitting whole-integer
 * fire damage ticks and transitioning burned-out structures to `"dead"`.
 */
export function stepBurningEnemies(
  enemies: readonly Enemy[],
  deltaTimeSec: number,
): {
  enemies: Enemy[];
  burnHits: AppliedArrowHit[];
  defeatedEnemyIds: string[];
} {
  if (deltaTimeSec <= 0) {
    return { enemies: [...enemies], burnHits: [], defeatedEnemyIds: [] };
  }

  const burnHits: AppliedArrowHit[] = [];
  const defeatedEnemyIds: string[] = [];
  const nextEnemies = enemies.map((enemy) => {
    if (enemy.state === "dead" || !enemy.isBurning) return enemy;

    const prevRemaining = enemy.burnRemainingSec ?? 0;
    const effectiveDt = Math.min(deltaTimeSec, prevRemaining);
    const nextRemaining = Math.max(0, prevRemaining - deltaTimeSec);
    const nextBuffer =
      (enemy.burnDamageBuffer ?? 0) +
      FIRE_ARROW_CONFIG.burnDamagePerSec * effectiveDt;
    const wholeTickDamage = Math.floor(nextBuffer);

    let nextHp = enemy.hp;
    let remainingBuffer = nextBuffer;
    if (wholeTickDamage >= 1) {
      remainingBuffer -= wholeTickDamage;
      nextHp = Math.max(0, enemy.hp - wholeTickDamage);
      burnHits.push({
        targetId: enemy.id,
        damage: wholeTickDamage,
        isCrit: false,
        isFire: true,
        x: getEnemyCenterX(enemy),
        y: enemy.y,
      });
    }

    if (nextHp <= 0) {
      defeatedEnemyIds.push(enemy.id);
      return {
        ...enemy,
        hp: 0,
        state: "dead" as const,
        isSwinging: false,
        isBurning: false,
        burnRemainingSec: 0,
        burnDamageBuffer: 0,
        deathElapsedSec: 0,
      };
    }

    return {
      ...enemy,
      hp: nextHp,
      isBurning: nextRemaining > 0,
      burnRemainingSec: nextRemaining,
      burnDamageBuffer: nextRemaining > 0 ? remainingBuffer : 0,
    };
  });

  return { enemies: nextEnemies, burnHits, defeatedEnemyIds };
}

/**
 * Applies arrow hit events to matching living enemies.
 * Wooden structures are immune to normal arrows (`0` damage, `isImmune: true`),
 * while fire arrows damage them and have a chance to ignite them.
 */
export function applyArrowHits(
  enemies: readonly Enemy[],
  hitEvents: readonly ArrowHitEvent[],
  randomFn: () => number = Math.random,
): {
  enemies: Enemy[];
  defeatedEnemyIds: string[];
  appliedHits: AppliedArrowHit[];
} {
  if (hitEvents.length === 0) {
    return {
      enemies: [...enemies],
      defeatedEnemyIds: [],
      appliedHits: [],
    };
  }

  const hitsByTargetId = new Map<string, ArrowHitEvent[]>();
  for (const event of hitEvents) {
    const list = hitsByTargetId.get(event.targetId) ?? [];
    list.push(event);
    hitsByTargetId.set(event.targetId, list);
  }

  const survivingEnemies: Enemy[] = [];
  const defeatedEnemyIds: string[] = [];
  const appliedHits: AppliedArrowHit[] = [];

  for (const enemy of enemies) {
    if (enemy.state === "dead") {
      survivingEnemies.push(enemy);
      continue;
    }

    const targetHits = hitsByTargetId.get(enemy.id);
    if (!targetHits) {
      survivingEnemies.push(enemy);
      continue;
    }

    const definition = ENEMY_DEFINITIONS[enemy.type];
    const spawnX = getEnemyCenterX(enemy);
    let totalDamage = 0;
    let isBurning = enemy.isBurning ?? false;
    let burnRemainingSec = enemy.burnRemainingSec ?? 0;

    for (const hit of targetHits) {
      if (definition.isWoodenStructure && !hit.isFireArrow) {
        appliedHits.push({
          targetId: enemy.id,
          damage: 0,
          isCrit: false,
          isImmune: true,
          x: spawnX,
          y: enemy.y,
        });
        continue;
      }

      const rawDamage = calculateArrowDamage(hit.impactPower, hit.hitZone);
      const damage = hit.isFireArrow
        ? Math.round(rawDamage * FIRE_ARROW_CONFIG.impactDamageMultiplier)
        : rawDamage;
      totalDamage += damage;
      appliedHits.push({
        targetId: enemy.id,
        damage,
        isCrit: hit.hitZone === "head",
        isFire: hit.isFireArrow,
        x: spawnX,
        y: enemy.y,
      });

      if (
        definition.isWoodenStructure &&
        hit.isFireArrow &&
        randomFn() < FIRE_ARROW_CONFIG.ignitionChance
      ) {
        isBurning = true;
        burnRemainingSec = FIRE_ARROW_CONFIG.burnDurationSec;
      }
    }

    const nextHp = Math.max(0, enemy.hp - totalDamage);
    if (nextHp <= 0) {
      defeatedEnemyIds.push(enemy.id);
      survivingEnemies.push({
        ...enemy,
        hp: 0,
        state: "dead",
        isSwinging: false,
        isBurning: false,
        burnRemainingSec: 0,
        deathElapsedSec: 0,
      });
    } else {
      survivingEnemies.push({
        ...enemy,
        hp: nextHp,
        isBurning,
        burnRemainingSec,
      });
    }
  }

  return { enemies: survivingEnemies, defeatedEnemyIds, appliedHits };
}

/**
 * Applies flat melee blade damage to all enemies hit by a stab, returning the
 * surviving enemies, defeated IDs, and per-hit damage info for floating text.
 */
export function applyMeleeHits(
  enemies: readonly Enemy[],
  hitTargetIds: readonly string[],
  damage: number,
): {
  enemies: Enemy[];
  defeatedEnemyIds: string[];
  appliedHits: AppliedArrowHit[];
} {
  if (hitTargetIds.length === 0) {
    return {
      enemies: [...enemies],
      defeatedEnemyIds: [],
      appliedHits: [],
    };
  }

  const hitSet = new Set(hitTargetIds);
  const survivingEnemies: Enemy[] = [];
  const defeatedEnemyIds: string[] = [];
  const appliedHits: AppliedArrowHit[] = [];

  for (const enemy of enemies) {
    if (enemy.state === "dead" || !hitSet.has(enemy.id)) {
      survivingEnemies.push(enemy);
      continue;
    }

    appliedHits.push({
      targetId: enemy.id,
      damage,
      isCrit: false,
      x: getEnemyCenterX(enemy),
      y: enemy.y,
    });

    const nextHp = Math.max(0, enemy.hp - damage);
    if (nextHp <= 0) {
      defeatedEnemyIds.push(enemy.id);
      survivingEnemies.push({
        ...enemy,
        hp: 0,
        state: "dead",
        isSwinging: false,
        deathElapsedSec: 0,
      });
    } else {
      survivingEnemies.push({ ...enemy, hp: nextHp });
    }
  }

  return { enemies: survivingEnemies, defeatedEnemyIds, appliedHits };
}
