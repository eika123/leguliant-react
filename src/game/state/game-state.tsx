import "../../index.css";

import { useCallback, useEffect, useRef, useState } from "react";
import Bar from "../../components/bar/bar";
import BuffBar from "../../components/buff-bar/buff-bar";
import {
  BOW_CONFIGS,
  DEFAULT_AIM_ANGLE_RAD,
  ELF_ARCHER_RIG,
  RUNNING_TORSO_SCALE_X,
  getArcherFrontShoulder,
  type BowId,
} from "../canvas/archer-renderer";
import GameCanvas from "../canvas/game-canvas";
import type { Point } from "../math";
import {
  BUFF_TICK_INTERVAL_MS,
  INITIAL_GROUND_BUFFS,
  MS_PER_SECOND,
  collectOverlappingBuffs,
  getArcherCenterX,
  getEffectiveChargeDurationMs,
  stepActiveBuffs,
  type ActiveBuff,
  type GroundBuff,
} from "./buffs";
import {
  advanceWalkPhase,
  calculateAimAngle,
  createArrow,
  createDamageNumber,
  getArcherPositionY,
  getGroundY,
  stepArrows,
  stepDamageNumbers,
  type ArrowTarget,
  type GameWorldState,
} from "./combat-simulation";
import { useKeyHold, usePowerCharge } from "./effects";
import {
  applyArrowHits,
  createInitialEnemies,
  getEnemyHitboxes,
  stepEnemies,
} from "./enemies";
import {
  DEFAULT_CHARGE_DURATION_MS,
  GAME_CONTROLS,
  INITIAL_ARCHER_X_PX,
  getMoveDirection,
  limitFrameDeltaSec,
  stepArcherX,
  type ChargePhase,
} from "./movement";

interface GameStateProps {
  width: number;
  height: number;
  bowId?: BowId;
  chargeDurationMs?: number;
  showHitboxes?: boolean;
}

function buildSortedArrowTargets(
  enemies: GameWorldState["enemies"],
  groundY: number,
): ArrowTarget[] {
  return [...enemies]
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
  bowId = "elven-longbow",
  chargeDurationMs = DEFAULT_CHARGE_DURATION_MS,
  showHitboxes = false,
}: GameStateProps) {
  const groundY = getGroundY(height);
  const archerY = getArcherPositionY(groundY, ELF_ARCHER_RIG.height);

  const [groundBuffs, setGroundBuffs] = useState<GroundBuff[]>(() => [
    ...INITIAL_GROUND_BUFFS,
  ]);
  const [activeBuffs, setActiveBuffs] = useState<ActiveBuff[]>([]);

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

  // Mutable simulation state updated at 60fps without triggering React re-renders.
  const worldRef = useRef<GameWorldState>({
    archerX: INITIAL_ARCHER_X_PX,
    archerY,
    moveDirection,
    walkPhase: 0,
    aimAngleRad: DEFAULT_AIM_ANGLE_RAD,
    groundY,
    enemies: createInitialEnemies(width, groundY),
    arrows: [],
    damageNumbers: [],
    groundBuffs: [...INITIAL_GROUND_BUFFS],
    elapsedTimeSec: 0,
  });

  const aimTargetRef = useRef<Point | null>(null);
  const nextArrowIdRef = useRef(1);
  const nextDamageNumberIdRef = useRef(1);
  const previousPhaseRef = useRef<ChargePhase>(phase);
  const chargePowerRef = useRef(0);
  const activeBuffsRef = useRef<ActiveBuff[]>(activeBuffs);
  const moveDirectionRef = useRef(moveDirection);

  activeBuffsRef.current = activeBuffs;
  moveDirectionRef.current = moveDirection;
  worldRef.current.groundY = groundY;
  worldRef.current.archerY = archerY;
  worldRef.current.moveDirection = moveDirection;
  worldRef.current.groundBuffs = groundBuffs;

  const handleAimTargetChange = useCallback((target: Point | null) => {
    aimTargetRef.current = target;
  }, []);

  // Spawn an arrow when the player releases a charged draw.
  useEffect(() => {
    if (phase === "charging") {
      chargePowerRef.current = power;
    } else if (previousPhaseRef.current === "charging" && phase === "released") {
      const world = worldRef.current;
      const torsoScaleX = moveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        world.archerX,
        world.archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
      );
      const aimAngleRad = aimTargetRef.current
        ? calculateAimAngle(frontShoulder, aimTargetRef.current)
        : DEFAULT_AIM_ANGLE_RAD;

      const arrowId = nextArrowIdRef.current++;
      world.arrows = [
        ...world.arrows,
        createArrow(
          arrowId,
          world.archerX,
          world.archerY,
          aimAngleRad,
          chargePowerRef.current,
          BOW_CONFIGS[bowId],
          torsoScaleX,
        ),
      ];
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

      const currentMoveDirection = moveDirectionRef.current;
      const previousArcherX = world.archerX;
      world.archerX = stepArcherX(
        world.archerX,
        currentMoveDirection,
        deltaTimeSec,
        width,
      );
      const movedDistancePx = Math.abs(world.archerX - previousArcherX);
      world.walkPhase = advanceWalkPhase(
        world.walkPhase,
        movedDistancePx,
        currentMoveDirection,
        deltaTimeSec,
      );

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
        }
      }

      const torsoScaleX =
        currentMoveDirection !== 0 ? RUNNING_TORSO_SCALE_X : 1;
      const frontShoulder = getArcherFrontShoulder(
        world.archerX,
        world.archerY,
        ELF_ARCHER_RIG,
        torsoScaleX,
      );
      world.aimAngleRad = aimTargetRef.current
        ? calculateAimAngle(frontShoulder, aimTargetRef.current)
        : DEFAULT_AIM_ANGLE_RAD;

      const archerCenterX = getArcherCenterX(
        world.archerX,
        ELF_ARCHER_RIG.width,
      );
      const movedEnemies = stepEnemies(
        world.enemies,
        archerCenterX,
        deltaTimeSec,
      );

      const targets = buildSortedArrowTargets(movedEnemies, world.groundY);
      const { arrows: nextArrows, hitEvents } = stepArrows(
        world.arrows,
        deltaTimeSec,
        width,
        world.groundY,
        targets,
      );
      world.arrows = nextArrows;

      const { enemies: survivingEnemies, appliedHits } = applyArrowHits(
        movedEnemies,
        hitEvents,
      );
      world.enemies = survivingEnemies;

      const steppedNumbers = stepDamageNumbers(
        world.damageNumbers,
        deltaTimeSec,
      );
      if (appliedHits.length > 0) {
        const spawnedNumbers = appliedHits.map((hit) =>
          createDamageNumber(
            nextDamageNumberIdRef.current++,
            hit.damage,
            hit.x,
            hit.y,
            hit.isCrit,
          ),
        );
        world.damageNumbers = [...steppedNumbers, ...spawnedNumbers];
      } else {
        world.damageNumbers = steppedNumbers;
      }

      animationFrameId = requestAnimationFrame(stepFrame);
    };

    animationFrameId = requestAnimationFrame(stepFrame);
    return () => cancelAnimationFrame(animationFrameId);
  }, [width]);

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
        <BuffBar activeBuffs={activeBuffs} />
        <GameCanvas
          worldRef={worldRef}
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
  bowId,
  chargeDurationMs,
  showHitboxes,
}: GameStateProps) {
  return (
    <GameState
      width={width}
      height={height}
      bowId={bowId}
      chargeDurationMs={chargeDurationMs}
      showHitboxes={showHitboxes}
    />
  );
}
