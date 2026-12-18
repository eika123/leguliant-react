import "../../index.css";

import { useEffect, useState } from "react";
import Bar from "../../components/bar/bar";
import BuffBar from "../../components/buff-bar/buff-bar";
import { ELF_ARCHER_RIG } from "../canvas/archer-renderer";
import GameCanvas from "../canvas/game-canvas";
import {
  BUFF_TICK_INTERVAL_MS,
  INITIAL_GROUND_BUFFS,
  MS_PER_SECOND,
  collectOverlappingBuffs,
  getEffectiveChargeDurationMs,
  stepActiveBuffs,
  type ActiveBuff,
  type GroundBuff,
} from "./buffs";
import { useKeyHold, usePowerCharge } from "./effects";
import {
  DEFAULT_CHARGE_DURATION_MS,
  DEFAULT_STAGE_WIDTH_PX,
  GAME_CONTROLS,
  INITIAL_ARCHER_X_PX,
  getMoveDirection,
  limitFrameDeltaSec,
  stepArcherX,
} from "./movement";

interface GameStateProps {
  width?: number;
  height?: number;
  chargeDurationMs?: number;
}

function GameState({
  width,
  height,
  chargeDurationMs = DEFAULT_CHARGE_DURATION_MS,
}: GameStateProps) {
  const [archerX, setArcherX] = useState(INITIAL_ARCHER_X_PX);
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

  useEffect(() => {
    if (moveDirection === 0) return;

    let frameId = 0;
    let lastTimeMs = performance.now();
    const stageWidthPx = width ?? DEFAULT_STAGE_WIDTH_PX;

    const step = (nowMs: number) => {
      const deltaTimeSec = limitFrameDeltaSec(nowMs - lastTimeMs);
      lastTimeMs = nowMs;

      setArcherX((prevArcherX) =>
        stepArcherX(prevArcherX, moveDirection, deltaTimeSec, stageWidthPx),
      );
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [moveDirection, width]);

  useEffect(() => {
    if (groundBuffs.length === 0) return;

    const pickupResult = collectOverlappingBuffs(
      archerX,
      ELF_ARCHER_RIG.width,
      groundBuffs,
      activeBuffs,
    );
    if (pickupResult.collectedTypes.length === 0) return;

    setGroundBuffs(pickupResult.remainingGroundBuffs);
    setActiveBuffs(pickupResult.activeBuffs);
  }, [archerX, groundBuffs, activeBuffs]);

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
          power={power}
          phase={phase}
          width={width}
          height={height}
          archerX={archerX}
          moveDirection={moveDirection}
          groundBuffs={groundBuffs}
        />
      </div>
    </>
  );
}

/** Entry component for the playable archery game, wiring controls, power bar, and canvas stage. */
export function Game({ width, height, chargeDurationMs }: GameStateProps) {
  return (
    <GameState
      width={width}
      height={height}
      chargeDurationMs={chargeDurationMs}
    />
  );
}
