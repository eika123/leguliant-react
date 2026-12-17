import { APITester } from "./APITester";
import "./index.css";

import logo from "../icons/bun-tutorial/logo.svg";
import reactLogo from "../icons/bun-tutorial/react.svg";

import LoaderIcon from "./components/util/loader-icon/loader-icon";
import PowerBar from "./components/power-bar/power-bar";
import GameCanvas from "./components/game-canvas/game-canvas";

import { useEffect, useState, useRef } from "react";

function useKeyHold(key: string): boolean {
  const [isHeld, setIsHeld] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === key && !e.repeat) setIsHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === key) setIsHeld(false);
    };
    const onBlur = () => setIsHeld(false);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [key]);

  return isHeld;
}

const TIME_IN_MILLISECONDS_TO_COUNTDOWN = 1200;
const INTERVAL_IN_MILISECONDS = 25;

function useTimer(allowed_time: number, active: boolean): number {
  const [time, setTime] = useState(allowed_time);
  const referenceTime = useRef(Date.now());

  useEffect(() => {
    const decrementTime = () => {
      const now = Date.now();
      const interval = now - referenceTime.current;
      referenceTime.current = now;
      setTime((prevTime) => Math.max(0, prevTime - interval));
    };

    if (!active) {
      setTime(allowed_time);
      referenceTime.current = Date.now();
    } else {
      referenceTime.current = Date.now();
      const id = setTimeout(decrementTime, INTERVAL_IN_MILISECONDS);
      return () => clearTimeout(id);
    }
  }, [time, active]);
  return time;
}

function usePowerCharge(isCharging: boolean): { power: number; phase: string } {
  const available_time = TIME_IN_MILLISECONDS_TO_COUNTDOWN;
  const time = useTimer(available_time, isCharging);
  const [power, setPower] = useState(0);
  const [phase, setPhase] = useState("idle");

  const hasDischarged = useRef(false);

  useEffect(() => {
    if (isCharging) {
      hasDischarged.current = false;
      // update power every interval
      setPower(1 - time / available_time);
      setPhase("charging");
    } else {
      // discharge: smash an enemy
      // can only discharge once per loaded discharge
      hasDischarged.current = true;
      setPhase("released");

      // clear power
      setPower(0);
    }
  }, [time, isCharging]);

  return { power: power, phase: phase };
}

export function App() {
  const isCharging = useKeyHold("Space");
  const { power, phase } = usePowerCharge(isCharging);
  return (
    <div className="app">
      <LoaderIcon />
      <div className="logo-container">
        <img src={logo} alt="Bun Logo" className="logo bun-logo" />
        <img src={reactLogo} alt="React Logo" className="logo react-logo" />
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "1.5rem",
        }}
      >
        <div style={{ visibility: phase == "charging" ? "visible" : "hidden" }}>
          <PowerBar power={power} orientation="vertical" />
        </div>
        <GameCanvas power={power} phase={phase} />
      </div>
    </div>
  );
}

export default App;
