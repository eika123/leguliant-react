import "../../index.css";

import { useEffect, useState } from "react";
import Bar from "../../components/bar/bar";
import GameCanvas from "../canvas/game-canvas";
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
  const isCharging = useKeyHold(GAME_CONTROLS.chargeKey);
  const { power, phase } = usePowerCharge(isCharging, chargeDurationMs);

  const [archerX, setArcherX] = useState(INITIAL_ARCHER_X_PX);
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

  return (
    <>
      <div style={{ visibility: phase === "charging" ? "visible" : "hidden" }}>
        <Bar value={power} orientation="vertical" />
      </div>
      <GameCanvas
        power={power}
        phase={phase}
        width={width}
        height={height}
        archerX={archerX}
        moveDirection={moveDirection}
      />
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
