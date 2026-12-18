import "../../index.css";

import { useKeyHold, usePowerCharge } from "./effects";
import Bar from "../bar/bar";
import GameCanvas from "../game-canvas/game-canvas";
import { useState, useEffect } from "react";

interface GameStateProps {
  width?: number;
  height?: number;
}

const MOVE_SPEED_PX_PER_SEC = 220;

function GameState({ width, height }: GameStateProps) {
  const isCharging = useKeyHold("Space");
  const { power, phase } = usePowerCharge(isCharging);

  const [archerX, setArcherX] = useState(24);
  const movingLeft = useKeyHold("KeyJ");
  const movingRight = useKeyHold("KeyK");
  const moveDir = (movingRight ? 1 : 0) - (movingLeft ? 1 : 0);

  useEffect(() => {
    if (!movingLeft && !movingRight) return;

    let frameId = 0;
    let lastTime = performance.now();
    const maxArcherX = (width ?? 640) - 140;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dir = (movingRight ? 1 : 0) - (movingLeft ? 1 : 0);

      if (dir !== 0) {
        setArcherX((prev) =>
          Math.max(0, Math.min(maxArcherX, prev + dir * MOVE_SPEED_PX_PER_SEC * dt)),
        );
      }
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [movingLeft, movingRight, width]);

  return (
    <>
      <div style={{ visibility: phase == "charging" ? "visible" : "hidden" }}>
        <Bar value={power} orientation="vertical" />
      </div>
      <GameCanvas
        power={power}
        phase={phase}
        width={width}
        height={height}
        archerX={archerX}
        moveDir={moveDir}
      />
    </>
  );
}

export function Game({ width, height }: GameStateProps) {
  return <GameState width={width} height={height} />;
}
