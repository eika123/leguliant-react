import "../../index.css";

import { useKeyHold, usePowerCharge } from "./effects";
import PowerBar from "../power-bar/power-bar";
import GameCanvas from "../game-canvas/game-canvas";

interface GameStateProps {
  width?: number;
  height?: number;
}

function GameState({ width, height }: GameStateProps) {
  const isCharging = useKeyHold("Space");
  const { power, phase } = usePowerCharge(isCharging);

  return (
    <>
      <div style={{ visibility: phase == "charging" ? "visible" : "hidden" }}>
        <PowerBar power={power} orientation="vertical" />
      </div>
      <GameCanvas power={power} phase={phase} width={width} height={height} />
    </>
  );
}

export function Game({ width, height }: GameStateProps) {
  return <GameState width={width} height={height} />;
}
