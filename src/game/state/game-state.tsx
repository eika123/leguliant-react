import "../../index.css";

import { useCallback, useEffect, useRef, useState } from "react";
import Bar from "../../components/bar/bar";
import BuffBar from "../../components/buff-bar/buff-bar";
import SkillsBar from "../../components/skills-bar/skills-bar";
import {
  BOW_CONFIGS,
  DEFAULT_AIM_ANGLE_RAD,
  ELF_ARCHER_RIG,
  RUNNING_TORSO_SCALE_X,
  getArcherFrontShoulder,
  type BowId,
} from "../canvas/archer-renderer";
import {
  getEnemyRoadOffsetPx,
  getRampartArcherPlacement,
  getRampartGateTargetX,
  getSiegeRoadCenterY,
} from "../canvas/rampart-perspective";
import GameCanvas from "../canvas/game-canvas";
import type { Point } from "../math";
import {
  BUFF_TICK_INTERVAL_MS,
  INITIAL_GROUND_BUFFS,
  MS_PER_SECOND,
  calculateRegenHeal,
  collectOverlappingBuffs,
  getArcherCenterX,
  getEffectiveChargeDurationMs,
  stepActiveBuffs,
  type ActiveBuff,
  type GroundBuff,
} from "./buffs";
import {
  ARCHER_DEATH_DURATION_SEC,
  MELEE_ATTACK_CONFIG,
  advanceWalkPhase,
  calculateAimAngle,
  createArrow,
  createBloodSplatter,
  createDamageNumber,
  createInitialMeleeAttackState,
  detectMeleeHits,
  getArcherPositionY,
  getGroundY,
  getMeleeHitbox,
  stepArrows,
  stepBloodParticles,
  stepDamageNumbers,
  stepMeleeAttack,
  tryStartMeleeAttack,
  type ArrowTarget,
  type BloodParticle,
  type GameWorldState,
} from "./combat-simulation";
import { useKeyHold, usePowerCharge } from "./effects";
import {
  ENEMY_DEATH_DURATION_SEC,
  ENEMY_DEFINITIONS,
  applyArrowHits,
  applyMeleeHits,
  createEnemy,
  getEnemyHitboxes,
  stepBurningEnemies,
  stepEnemies,
} from "./enemies";
import {
  SKILL_DEFINITIONS,
  consumeSkillCharge,
  createInitialSkillStates,
  stepSkills,
  tryActivateSkill,
  type SkillId,
  type SkillState,
} from "./skills";
import {
  LEVEL_CONFIGS,
  PLAYER_RAMPART_BOUNDS,
  WALL_DEFENSE_RAM_WAVES,
  WALL_DEFENSE_WAVE_INTERVAL_SEC,
  createInitialAllies,
  createLevelEnemies,
  createWallDefenseWaveEnemies,
  getArcherFloorY,
  getArcherHorizontalBounds,
  hasBatteringRamBreachedWall,
  isBatteringRamDestroyed,
  stepAllyArchers,
  type LevelId,
} from "./levels";
import {
  MISSION_CONFIG,
  createInitialMissionState,
  formatMissionClock,
  stepMission,
  type MissionState,
  type MissionStatus,
} from "./mission";
import {
  DEFAULT_CHARGE_DURATION_MS,
  GAME_CONTROLS,
  INITIAL_ARCHER_X_PX,
  PLAYER_HEALTH_CONFIG,
  getMoveDirection,
  limitFrameDeltaSec,
  stepArcherX,
  type ChargePhase,
} from "./movement";

interface GameStateProps {
  width: number;
  height: number;
  levelId?: LevelId;
  onExitToMenu?: () => void;
  bowId?: BowId;
  chargeDurationMs?: number;
  showHitboxes?: boolean;
}

function buildSortedArrowTargets(
  enemies: GameWorldState["enemies"],
  groundY: number,
): ArrowTarget[] {
  return enemies
    .filter((enemy) => enemy.state !== "dead")
    .sort((first, second) => first.x - second.x)
    .map((enemy) => ({
      id: enemy.id,
      x: enemy.x,
      y: enemy.y,
      hitboxes: getEnemyHitboxes(enemy, groundY),
    }));
}

function GameState({
  width,
  height,
  levelId = "field-skirmish",
  onExitToMenu,
  bowId = "elven-longbow",
  chargeDurationMs = DEFAULT_CHARGE_DURATION_MS,
  showHitboxes = false,
}: GameStateProps) {
  const level = LEVEL_CONFIGS[levelId];
  const groundY = getGroundY(height);
  const archerFloorY = getArcherFloorY(level, groundY);
  const archerY = getArcherPositionY(archerFloorY, ELF_ARCHER_RIG.height);
  const initialBuffs = level.hasGroundBuffs ? [...INITIAL_GROUND_BUFFS] : [];

  const [groundBuffs, setGroundBuffs] = useState<GroundBuff[]>(
    () => initialBuffs,
  );
  const [activeBuffs, setActiveBuffs] = useState<ActiveBuff[]>([]);
  const [archerHp, setArcherHp] = useState<number>(PLAYER_HEALTH_CONFIG.maxHp);
  const [missionSecondsLeft, setMissionSecondsLeft] = useState<number>(
    MISSION_CONFIG.durationSec,
  );
  const [enemiesDefeated, setEnemiesDefeated] = useState<number>(0);
  const [missionStatus, setMissionStatus] = useState<MissionStatus>("active");
  const [skills, setSkills] = useState<Record<SkillId, SkillState>>(() =>
    createInitialSkillStates(),
  );
  const isMissionOver = missionStatus !== "active";

  const isCharging = useKeyHold(GAME_CONTROLS.chargeKey);
  const effectiveChargeDurationMs = getEffectiveChargeDurationMs(
    chargeDurationMs,
    activeBuffs,
  );
  const { power, phase } = usePowerCharge(
    isCharging,
    effectiveChargeDurationMs,
  );

  const isMovingLeft = useKeyHold(GAME_CONTROLS.moveLeftKey);
  const isMovingRight = useKeyHold(GAME_CONTROLS.moveRightKey);
  const moveDirection = getMoveDirection(isMovingLeft, isMovingRight);

  const initialPlacement = level.isWallLevel
    ? getRampartArcherPlacement(
        PLAYER_RAMPART_BOUNDS.initialDepth,
        groundY,
        ELF_ARCHER_RIG.width,
        ELF_ARCHER_RIG.groundOffsetY,
      )
    : {
        x: level.initialArcherX,
        y: archerY,
        floorY: archerY,
        scale: 1,
      };

  // Mutable simulation state updated at 60fps without triggering React re-renders.
  const worldRef = useRef<GameWorldState>({
    archerX: initialPlacement.x,
    archerY: initialPlacement.y,
    archerScale: initialPlacement.scale,
    archerRampartDepth: level.isWallLevel
      ? PLAYER_RAMPART_BOUNDS.initialDepth
      : 0,
    moveDirection,
    walkPhase: 0,
    aimAngleRad: level.isWallLevel ? 0.25 : DEFAULT_AIM_ANGLE_RAD,
    groundY,
    enemies: createLevelEnemies(level, width, groundY),
    allies: createInitialAllies(level, groundY),
    arrows: [],
    damageNumbers: [],
    bloodParticles: [],
    meleeAttack: createInitialMeleeAttackState(),
    archerDeathElapsedSec: 0,
    groundBuffs: initialBuffs,
    elapsedTimeSec: 0,
  });

  const aimTargetRef = useRef<Point | null>(null);
  const nextArrowIdRef = useRef(1);
  const nextDamageNumberIdRef = useRef(1);
  const previousPhaseRef = useRef<ChargePhase>(phase);
  const chargePowerRef = useRef(0);
  const wallWaveIndexRef = useRef(0);
  const activeBuffsRef = useRef<ActiveBuff[]>(activeBuffs);
  const archerHpRef = useRef<number>(archerHp);
  const missionRef = useRef<MissionState>(createInitialMissionState());
  const skillsRef = useRef<Record<SkillId, SkillState>>(skills);
  const regenHealBufferRef = useRef<number>(0);
  const moveDirectionRef = useRef(moveDirection);

  activeBuffsRef.current = activeBuffs;
  archerHpRef.current = archerHp;
  skillsRef.current = skills;
  moveDirectionRef.current = moveDirection;
  worldRef.current.groundY = groundY;
  if (!level.isWallLevel) {
    worldRef.current.archerY = archerY;
    worldRef.current.archerScale = 1;
  }
  worldRef.current.moveDirection = moveDirection;
  worldRef.current.groundBuffs = groundBuffs;

  const handleAimTargetChange = useCallback((target: Point | null) => {
    aimTargetRef.current = target;
  }, []);

  const handleActivateSkill = useCallback((skillId: SkillId) => {
    if (missionRef.current.status !== "active") return;
    const prev = skillsRef.current[skillId];
    const next = tryActivateSkill(prev);
    if (next === prev) return;
    const updated = { ...skillsRef.current, [skillId]: next };
    skillsRef.current = updated;
    setSkills(updated);
  }, []);

  const restartGame = useCallback(() => {
    const resetBuffs = level.hasGroundBuffs ? [...INITIAL_GROUND_BUFFS] : [];
    const resetSkills = createInitialSkillStates();
    const resetPlacement = level.isWallLevel
      ? getRampartArcherPlacement(
          PLAYER_RAMPART_BOUNDS.initialDepth,
          groundY,
          ELF_ARCHER_RIG.width,
          ELF_ARCHER_RIG.groundOffsetY,
        )
      : {
          x: level.initialArcherX,
          y: archerY,
          floorY: archerY,
          scale: 1,
        };
    worldRef.current = {
      archerX: resetPlacement.x,
      archerY: resetPlacement.y,
      archerScale: resetPlacement.scale,
      archerRampartDepth: level.isWallLevel
        ? PLAYER_RAMPART_BOUNDS.initialDepth
        : 0,
      moveDirection: 0,
      walkPhase: 0,
      aimAngleRad: level.isWallLevel ? 0.25 : DEFAULT_AIM_ANGLE_RAD,
      groundY,
      enemies: createLevelEnemies(level, width, groundY),
      allies: createInitialAllies(level, groundY),
      arrows: [],
      damageNumbers: [],
      bloodParticles: [],
      meleeAttack: createInitialMeleeAttackState(),
      archerDeathElapsedSec: 0,
      groundBuffs: resetBuffs,
      elapsedTimeSec: 0,
    };
    activeBuffsRef.current = [];
    archerHpRef.current = PLAYER_HEALTH_CONFIG.maxHp;
    missionRef.current = createInitialMissionState();
    skillsRef.current = resetSkills;
    regenHealBufferRef.current = 0;
    chargePowerRef.current = 0;
    wallWaveIndexRef.current = 0;
    setGroundBuffs(resetBuffs);
    setActiveBuffs([]);
    setSkills(resetSkills);
    setArcherHp(PLAYER_HEALTH_CONFIG.maxHp);
    setMissionSecondsLeft(MISSION_CONFIG.durationSec);
    setEnemiesDefeated(0);
    setMissionStatus("active");
  }, [archerY, groundY, level, width]);

  // Trigger twin-blade melee stab (KeyF), Fire Arrows skill (Digit1), or restart (KeyR).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (
        event.code === GAME_CONTROLS.restartKey &&
        missionRef.current.status !== "active"
      ) {
        restartGame();
        return;
      }
      if (missionRef.current.status !== "active") {
        return;
      }
      if (event.code === SKILL_DEFINITIONS["fire-arrows"].keyCode) {
        handleActivateSkill("fire-arrows");
        return;
      }
      if (event.code === SKILL_DEFINITIONS["double-shot"].keyCode) {
        handleActivateSkill("double-shot");
        return;
      }
      if (event.code === GAME_CONTROLS.meleeKey) {
        worldRef.current.meleeAttack = tryStartMeleeAttack(
          worldRef.current.meleeAttack,
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [restartGame, handleActivateSkill]);

  // Spawn an arrow when the player releases a charged draw.
  useEffect(() => {
    if (phase === "charging") {
      chargePowerRef.current = power;
    } else if (
      previousPhaseRef.current === "charging" &&
      phase === "released"
    ) {
      const world = worldRef.current;
      const torsoScaleX = moveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        world.archerX,
        world.archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
        world.archerScale,
      );
      const aimAngleRad = aimTargetRef.current
        ? calculateAimAngle(frontShoulder, aimTargetRef.current)
        : DEFAULT_AIM_ANGLE_RAD;

      const fireChargeResult = consumeSkillCharge(
        skillsRef.current["fire-arrows"],
      );
      const doubleShotResult = consumeSkillCharge(
        skillsRef.current["double-shot"],
      );
      if (fireChargeResult.didConsume || doubleShotResult.didConsume) {
        const updatedSkills = {
          ...skillsRef.current,
          "fire-arrows": fireChargeResult.state,
          "double-shot": doubleShotResult.state,
        };
        skillsRef.current = updatedSkills;
        setSkills(updatedSkills);
      }

      const DOUBLE_SHOT_SPREAD_RAD = 0.035;
      const aimAnglesRad = doubleShotResult.didConsume
        ? [
            aimAngleRad - DOUBLE_SHOT_SPREAD_RAD,
            aimAngleRad + DOUBLE_SHOT_SPREAD_RAD,
          ]
        : [aimAngleRad];

      const spawnedArrows = aimAnglesRad.map((shotAngleRad) => {
        const arrowId = nextArrowIdRef.current++;
        return createArrow(
          arrowId,
          world.archerX,
          world.archerY,
          shotAngleRad,
          chargePowerRef.current,
          BOW_CONFIGS[bowId],
          torsoScaleX,
          fireChargeResult.didConsume,
          world.archerScale,
        );
      });
      world.arrows = [...world.arrows, ...spawnedArrows];
      chargePowerRef.current = 0;
    }
    previousPhaseRef.current = phase;
  }, [phase, power, moveDirection, bowId]);

  // Single authoritative simulation loop driving archer movement, buffs, enemies, and arrows.
  useEffect(() => {
    let animationFrameId = 0;
    let lastTimeMs = performance.now();

    const stepFrame = (nowMs: number) => {
      const deltaTimeSec = limitFrameDeltaSec(nowMs - lastTimeMs);
      lastTimeMs = nowMs;

      const world = worldRef.current;
      world.elapsedTimeSec = nowMs / MS_PER_SECOND;

      if (missionRef.current.status !== "active") {
        world.damageNumbers = stepDamageNumbers(
          world.damageNumbers,
          deltaTimeSec,
        );
        world.bloodParticles = stepBloodParticles(
          world.bloodParticles,
          deltaTimeSec,
          world.groundY,
        );
        if (missionRef.current.status === "defeated") {
          world.archerDeathElapsedSec = Math.min(
            ARCHER_DEATH_DURATION_SEC,
            world.archerDeathElapsedSec + deltaTimeSec,
          );
        }
        world.enemies = world.enemies
          .map((enemy) =>
            enemy.state === "dead"
              ? {
                  ...enemy,
                  deathElapsedSec: enemy.deathElapsedSec + deltaTimeSec,
                }
              : enemy,
          )
          .filter(
            (enemy) =>
              enemy.state !== "dead" ||
              enemy.deathElapsedSec < ENEMY_DEATH_DURATION_SEC,
          );
        animationFrameId = requestAnimationFrame(stepFrame);
        return;
      }

      const previousMission = missionRef.current;
      const previousWholeSeconds = Math.ceil(previousMission.remainingSec);
      const livingEnemyCount = world.enemies.filter(
        (enemy) => enemy.state !== "dead",
      ).length;
      const { state: steppedMission, spawnType } = stepMission(
        previousMission,
        deltaTimeSec,
        livingEnemyCount,
        archerHpRef.current > 0,
        undefined,
        !level.isWallLevel,
      );
      missionRef.current = steppedMission;

      const nextWholeSeconds = Math.ceil(steppedMission.remainingSec);
      if (nextWholeSeconds !== previousWholeSeconds) {
        setMissionSecondsLeft(nextWholeSeconds);
      }
      if (steppedMission.status !== previousMission.status) {
        setMissionStatus(steppedMission.status);
      }

      if (spawnType) {
        const spawnedEnemy = createEnemy(
          `enemy-${previousMission.nextEnemyId}`,
          spawnType,
          width + MISSION_CONFIG.spawnOffscreenOffsetPx,
          world.groundY,
        );
        world.enemies = [...world.enemies, spawnedEnemy];
      }

      if (steppedMission.status !== "active") {
        world.damageNumbers = stepDamageNumbers(
          world.damageNumbers,
          deltaTimeSec,
        );
        animationFrameId = requestAnimationFrame(stepFrame);
        return;
      }

      const currentMoveDirection = moveDirectionRef.current;
      const previousArcherX = world.archerX;
      if (level.isWallLevel) {
        // Right/D moves deeper up the rampart; Left/A returns toward the foreground gatehouse.
        const nextDepth = Math.max(
          PLAYER_RAMPART_BOUNDS.minDepth,
          Math.min(
            PLAYER_RAMPART_BOUNDS.maxDepth,
            world.archerRampartDepth +
              currentMoveDirection *
                PLAYER_RAMPART_BOUNDS.depthSpeedPerSec *
                deltaTimeSec,
          ),
        );
        world.archerRampartDepth = nextDepth;
        const placement = getRampartArcherPlacement(
          nextDepth,
          groundY,
          ELF_ARCHER_RIG.width,
          ELF_ARCHER_RIG.groundOffsetY,
        );
        world.archerX = placement.x;
        world.archerY = placement.y;
        world.archerScale = placement.scale;
      } else {
        const horizontalBounds = getArcherHorizontalBounds(
          level,
          width,
          ELF_ARCHER_RIG.width,
        );
        world.archerX = stepArcherX(
          world.archerX,
          currentMoveDirection,
          deltaTimeSec,
          width,
          horizontalBounds.minX,
          horizontalBounds.maxX,
        );
        world.archerScale = 1;
      }
      const movedDistancePx = Math.abs(world.archerX - previousArcherX);
      world.walkPhase = advanceWalkPhase(
        world.walkPhase,
        movedDistancePx,
        currentMoveDirection,
        deltaTimeSec,
      );

      const pendingCombatTexts: ReturnType<typeof createDamageNumber>[] = [];
      const pendingBloodParticles: BloodParticle[] = [];

      if (world.groundBuffs.length > 0) {
        const pickupResult = collectOverlappingBuffs(
          world.archerX,
          ELF_ARCHER_RIG.width,
          world.groundBuffs,
          activeBuffsRef.current,
        );
        if (pickupResult.collectedTypes.length > 0) {
          world.groundBuffs = pickupResult.remainingGroundBuffs;
          activeBuffsRef.current = pickupResult.activeBuffs;
          setGroundBuffs(pickupResult.remainingGroundBuffs);
          setActiveBuffs(pickupResult.activeBuffs);
          if (pickupResult.instantHealAmount > 0) {
            const healedHp = Math.min(
              PLAYER_HEALTH_CONFIG.maxHp,
              archerHpRef.current + pickupResult.instantHealAmount,
            );
            const actualHeal = healedHp - archerHpRef.current;
            archerHpRef.current = healedHp;
            setArcherHp(healedHp);
            pendingCombatTexts.push(
              createDamageNumber(
                nextDamageNumberIdRef.current++,
                actualHeal > 0 ? actualHeal : pickupResult.instantHealAmount,
                getArcherCenterX(world.archerX, ELF_ARCHER_RIG.width),
                world.archerY,
                false,
                0,
                false,
                true,
              ),
            );
          }
        }
      }

      const torsoScaleX =
        currentMoveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        world.archerX,
        world.archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
        world.archerScale,
      );
      world.aimAngleRad = aimTargetRef.current
        ? calculateAimAngle(frontShoulder, aimTargetRef.current)
        : DEFAULT_AIM_ANGLE_RAD;

      const archerCenterX = getArcherCenterX(
        world.archerX,
        ELF_ARCHER_RIG.width,
      );
      const enemyTargetX = level.isWallLevel
        ? getRampartGateTargetX(groundY)
        : archerCenterX;
      const { enemies: steppedEnemies, playerDamage } = stepEnemies(
        world.enemies,
        enemyTargetX,
        deltaTimeSec,
      );
      // On Level 1, keep enemies walking along the brown siege road into the gate center
      // with deterministic dispersion around the doorway so swarms fan out organically.
      const movedEnemies = level.isWallLevel
        ? steppedEnemies.map((enemy) => {
            const definition = ENEMY_DEFINITIONS[enemy.type];
            const centerX = enemy.x + definition.widthPx / 2;
            const spreadPx = enemy.type === "battering-ram" ? 6 : 22;
            const roadY =
              getSiegeRoadCenterY(centerX, width, groundY) +
              getEnemyRoadOffsetPx(enemy.id, spreadPx);
            return {
              ...enemy,
              y: roadY - definition.heightPx + definition.groundOverlapPx,
            };
          })
        : steppedEnemies;

      // Step fellow elven archers on the wall and spawn their arrows
      if (world.allies.length > 0) {
        const { allies: nextAllies, firedShots } = stepAllyArchers(
          world.allies,
          movedEnemies,
          deltaTimeSec,
        );
        world.allies = nextAllies;
        if (firedShots.length > 0) {
          const allyArrows = firedShots.map((shot) =>
            createArrow(
              nextArrowIdRef.current++,
              shot.x,
              shot.y,
              shot.aimAngleRad,
              shot.power,
              BOW_CONFIGS[bowId],
              1,
              false,
              shot.scale,
            ),
          );
          world.arrows = [...world.arrows, ...allyArrows];
        }
      }

      if (!level.isWallLevel && playerDamage > 0) {
        const nextArcherHp = Math.max(0, archerHpRef.current - playerDamage);
        archerHpRef.current = nextArcherHp;
        setArcherHp(nextArcherHp);
        pendingCombatTexts.push(
          createDamageNumber(
            nextDamageNumberIdRef.current++,
            playerDamage,
            archerCenterX,
            world.archerY,
            false,
            undefined,
            true,
          ),
        );
        pendingBloodParticles.push(
          ...createBloodSplatter(
            archerCenterX,
            world.archerY + ELF_ARCHER_RIG.height * 0.45,
            -1,
          ),
        );
      }

      const regenDelta = calculateRegenHeal(
        activeBuffsRef.current,
        deltaTimeSec,
      );
      if (regenDelta > 0 && archerHpRef.current < PLAYER_HEALTH_CONFIG.maxHp) {
        regenHealBufferRef.current += regenDelta;
        const wholeHeal = Math.floor(regenHealBufferRef.current);
        if (wholeHeal >= 1) {
          regenHealBufferRef.current -= wholeHeal;
          const nextHp = Math.min(
            PLAYER_HEALTH_CONFIG.maxHp,
            archerHpRef.current + wholeHeal,
          );
          const actualHeal = nextHp - archerHpRef.current;
          archerHpRef.current = nextHp;
          setArcherHp(nextHp);
          if (actualHeal > 0) {
            pendingCombatTexts.push(
              createDamageNumber(
                nextDamageNumberIdRef.current++,
                actualHeal,
                archerCenterX,
                world.archerY,
                false,
                undefined,
                false,
                true,
              ),
            );
          }
        }
      }

      const targets = buildSortedArrowTargets(movedEnemies, world.groundY);
      const { arrows: nextArrows, hitEvents } = stepArrows(
        world.arrows,
        deltaTimeSec,
        width,
        world.groundY,
        targets,
      );
      world.arrows = nextArrows;

      const {
        enemies: arrowHitEnemies,
        defeatedEnemyIds: arrowDefeatedIds,
        appliedHits: arrowAppliedHits,
      } = applyArrowHits(movedEnemies, hitEvents);

      const {
        enemies: burnedEnemies,
        burnHits,
        defeatedEnemyIds: burnDefeatedIds,
      } = stepBurningEnemies(arrowHitEnemies, deltaTimeSec);

      let nextMeleeAttack = stepMeleeAttack(world.meleeAttack, deltaTimeSec);
      let finalEnemies = burnedEnemies;
      const allAppliedHits = [...arrowAppliedHits, ...burnHits];
      let newlyDefeatedCount = arrowDefeatedIds.length + burnDefeatedIds.length;

      if (
        nextMeleeAttack.isActive &&
        !nextMeleeAttack.hasDealtDamage &&
        nextMeleeAttack.elapsedSec >=
          nextMeleeAttack.durationSec * MELEE_ATTACK_CONFIG.hitTriggerProgress
      ) {
        nextMeleeAttack = { ...nextMeleeAttack, hasDealtDamage: true };
        const meleeHitbox = getMeleeHitbox(
          world.archerX,
          world.archerY,
          ELF_ARCHER_RIG.width,
          ELF_ARCHER_RIG.height,
        );
        const meleeTargets = buildSortedArrowTargets(
          finalEnemies,
          world.groundY,
        );
        const meleeHitIds = detectMeleeHits(meleeHitbox, meleeTargets);
        const {
          enemies: meleeHitEnemies,
          defeatedEnemyIds: meleeDefeatedIds,
          appliedHits: meleeAppliedHits,
        } = applyMeleeHits(
          finalEnemies,
          meleeHitIds,
          MELEE_ATTACK_CONFIG.damage,
        );
        finalEnemies = meleeHitEnemies;
        newlyDefeatedCount += meleeDefeatedIds.length;
        allAppliedHits.push(...meleeAppliedHits);
        for (const meleeHit of meleeAppliedHits) {
          pendingBloodParticles.push(
            ...createBloodSplatter(meleeHit.x, meleeHit.y + 45, 1),
          );
        }
      }

      if (newlyDefeatedCount > 0) {
        const nextDefeatedTotal =
          missionRef.current.enemiesDefeated + newlyDefeatedCount;
        missionRef.current = {
          ...missionRef.current,
          enemiesDefeated: nextDefeatedTotal,
        };
        setEnemiesDefeated(nextDefeatedTotal);
      }

      world.meleeAttack = nextMeleeAttack;
      world.enemies = finalEnemies;

      if (level.isWallLevel) {
        if (hasBatteringRamBreachedWall(finalEnemies, level, groundY)) {
          missionRef.current = { ...missionRef.current, status: "defeated" };
          setMissionStatus("defeated");
        } else {
          const nextWaveIndex = wallWaveIndexRef.current + 1;
          const hasMoreWaves = nextWaveIndex < WALL_DEFENSE_RAM_WAVES.length;
          const nextWaveTriggerSec =
            nextWaveIndex * WALL_DEFENSE_WAVE_INTERVAL_SEC;

          if (
            hasMoreWaves &&
            missionRef.current.elapsedSec >= nextWaveTriggerSec
          ) {
            wallWaveIndexRef.current = nextWaveIndex;
            world.enemies = [
              ...finalEnemies,
              ...createWallDefenseWaveEnemies(nextWaveIndex, width, groundY),
            ];
          } else if (
            !hasMoreWaves &&
            isBatteringRamDestroyed(finalEnemies, level)
          ) {
            missionRef.current = { ...missionRef.current, status: "victory" };
            setMissionStatus("victory");
          }
        }
      }

      const steppedNumbers = stepDamageNumbers(
        world.damageNumbers,
        deltaTimeSec,
      );
      const spawnedNumbers = allAppliedHits.map((hit) =>
        createDamageNumber(
          nextDamageNumberIdRef.current++,
          hit.damage,
          hit.x,
          hit.y,
          hit.isCrit,
          undefined,
          false,
          false,
          { isFire: hit.isFire, isImmune: hit.isImmune },
        ),
      );
      spawnedNumbers.push(...pendingCombatTexts);
      world.damageNumbers =
        spawnedNumbers.length > 0
          ? [...steppedNumbers, ...spawnedNumbers]
          : steppedNumbers;

      const steppedBlood = stepBloodParticles(
        world.bloodParticles,
        deltaTimeSec,
        world.groundY,
      );
      world.bloodParticles =
        pendingBloodParticles.length > 0
          ? [...steppedBlood, ...pendingBloodParticles]
          : steppedBlood;

      animationFrameId = requestAnimationFrame(stepFrame);
    };

    animationFrameId = requestAnimationFrame(stepFrame);
    return () => cancelAnimationFrame(animationFrameId);
  }, [width, level, bowId]);

  const hasSkillCooldown = skills["fire-arrows"].cooldownRemainingSec > 0;
  useEffect(() => {
    if (!hasSkillCooldown) return;

    let lastTickMs = Date.now();
    const intervalId = setInterval(() => {
      const nowMs = Date.now();
      const deltaTimeSec = (nowMs - lastTickMs) / MS_PER_SECOND;
      lastTickMs = nowMs;

      setSkills((prevSkills) => {
        const nextSkills = stepSkills(prevSkills, deltaTimeSec);
        skillsRef.current = nextSkills;
        return nextSkills;
      });
    }, BUFF_TICK_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [hasSkillCooldown]);

  const hasActiveBuffs = activeBuffs.length > 0;
  useEffect(() => {
    if (!hasActiveBuffs) return;

    let lastTickMs = Date.now();
    const intervalId = setInterval(() => {
      const nowMs = Date.now();
      const deltaTimeSec = (nowMs - lastTickMs) / MS_PER_SECOND;
      lastTickMs = nowMs;

      setActiveBuffs((prevBuffs) => stepActiveBuffs(prevBuffs, deltaTimeSec));
    }, BUFF_TICK_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [hasActiveBuffs]);

  return (
    <>
      <div style={{ visibility: phase === "charging" ? "visible" : "hidden" }}>
        <Bar value={power} orientation="vertical" />
      </div>
      <div style={{ position: "relative" }}>
        <div
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            zIndex: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 4,
            pointerEvents: "none",
          }}
        >
          <Bar
            value={archerHp}
            max={PLAYER_HEALTH_CONFIG.maxHp}
            orientation="horizontal"
            size="md"
            fillColor="#dc2626"
            trackColor="#0f172a"
            transitionMs={120}
          />
          <span
            style={{
              fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
              fontSize: 12,
              fontWeight: 700,
              color: "#f8fafc",
              textShadow: "0 1px 2px rgba(0, 0, 0, 0.9)",
            }}
          >
            {archerHp} / {PLAYER_HEALTH_CONFIG.maxHp} HP
          </span>
        </div>
        <div
          style={{
            position: "absolute",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
            pointerEvents: "none",
          }}
        >
          <span
            style={{
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: 24,
              fontWeight: 800,
              color: missionSecondsLeft <= 15 ? "#facc15" : "#f8fafc",
              textShadow: "0 2px 4px rgba(0, 0, 0, 0.9)",
            }}
          >
            {level.isWallLevel
              ? "Stop the Battering Ram!"
              : formatMissionClock(missionSecondsLeft)}
          </span>
          <span
            style={{
              fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
              fontSize: 12,
              fontWeight: 700,
              color: "#cbd5e1",
              textShadow: "0 1px 2px rgba(0, 0, 0, 0.9)",
            }}
          >
            {level.title} · Defeated: {enemiesDefeated}
          </span>
        </div>
        {onExitToMenu && (
          <button
            type="button"
            onClick={onExitToMenu}
            style={{
              position: "absolute",
              bottom: 12,
              left: 12,
              zIndex: 25,
              padding: "6px 12px",
              borderRadius: 6,
              border: "1px solid #475569",
              background: "rgba(15, 23, 42, 0.85)",
              color: "#e2e8f0",
              fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ← Levels
          </button>
        )}
        <BuffBar activeBuffs={activeBuffs} />
        <SkillsBar skills={skills} onActivateSkill={handleActivateSkill} />
        {isMissionOver && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              background: "rgba(2, 6, 23, 0.58)",
              color: missionStatus === "victory" ? "#4ade80" : "#f8fafc",
              fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
              fontSize: 30,
              fontWeight: 800,
              textShadow: "0 2px 6px rgba(0, 0, 0, 0.9)",
              zIndex: 20,
              pointerEvents: "none",
            }}
          >
            <span>
              {missionStatus === "victory"
                ? level.isWallLevel
                  ? "Victory! The Gate Holds!"
                  : `Victory! Survived ${formatMissionClock(MISSION_CONFIG.durationSec)}`
                : level.isWallLevel
                  ? "Gate Breached!"
                  : "Defeated"}
            </span>
            <span style={{ fontSize: 18, color: "#e2e8f0", fontWeight: 700 }}>
              Enemies Defeated: {enemiesDefeated} — Press R to{" "}
              {missionStatus === "victory" ? "Play Again" : "Restart"}
            </span>
          </div>
        )}
        <GameCanvas
          worldRef={worldRef}
          level={level}
          power={power}
          phase={phase}
          bowId={bowId}
          width={width}
          height={height}
          showHitboxes={showHitboxes}
          onAimTargetChange={handleAimTargetChange}
        />
      </div>
    </>
  );
}

/** Entry component for the playable archery game, wiring controls, simulation loop, power bar, and canvas stage. */
export function Game({
  width,
  height,
  levelId,
  onExitToMenu,
  bowId,
  chargeDurationMs,
  showHitboxes,
}: GameStateProps) {
  return (
    <GameState
      width={width}
      height={height}
      levelId={levelId}
      onExitToMenu={onExitToMenu}
      bowId={bowId}
      chargeDurationMs={chargeDurationMs}
      showHitboxes={showHitboxes}
    />
  );
}
