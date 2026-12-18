import { useEffect, useRef, useState } from "react";
import {
  CHARGE_TICK_INTERVAL_MS,
  DEFAULT_CHARGE_DURATION_MS,
  computeChargePower,
  stepRemainingTimeMs,
  type ChargePhase,
} from "./movement";

/** Tracks whether a keyboard key (`event.code`) is currently held down, clearing on window blur. */
export function useKeyHold(key: string): boolean {
  const [isHeld, setIsHeld] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === key && !event.repeat) setIsHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === key) setIsHeld(false);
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

/** Counts down from `durationMs` in fixed ticks while `isActive` is true, resetting when inactive. */
export function useTimer(durationMs: number, isActive: boolean): number {
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const lastTickTimeRef = useRef(Date.now());

  useEffect(() => {
    if (!isActive) {
      setRemainingMs(durationMs);
      lastTickTimeRef.current = Date.now();
      return;
    }

    lastTickTimeRef.current = Date.now();
    const timeoutId = setTimeout(() => {
      const now = Date.now();
      const elapsedMs = now - lastTickTimeRef.current;
      lastTickTimeRef.current = now;
      setRemainingMs((prevRemainingMs) =>
        stepRemainingTimeMs(prevRemainingMs, elapsedMs),
      );
    }, CHARGE_TICK_INTERVAL_MS);

    return () => clearTimeout(timeoutId);
  }, [remainingMs, durationMs, isActive]);

  return remainingMs;
}

/**
 * Tracks bow draw power `[0, 1]` and phase (`"idle"` | `"charging"` | `"released"`).
 * Captures `chargeDurationMs` when a draw begins so draw-speed modifiers apply on the next draw.
 */
export function usePowerCharge(
  isCharging: boolean,
  chargeDurationMs: number = DEFAULT_CHARGE_DURATION_MS,
): {
  power: number;
  phase: ChargePhase;
} {
  // Capture chargeDurationMs when a draw begins so draw-speed buffs take effect
  // on the next draw instead of causing a mid-draw jump in the power bar.
  const activeDurationRef = useRef(chargeDurationMs);
  const wasChargingRef = useRef(false);

  if (isCharging && !wasChargingRef.current) {
    activeDurationRef.current = chargeDurationMs;
  } else if (!isCharging) {
    activeDurationRef.current = chargeDurationMs;
  }

  const effectiveDurationMs = activeDurationRef.current;
  const remainingMs = useTimer(effectiveDurationMs, isCharging);
  const [power, setPower] = useState(0);
  const [phase, setPhase] = useState<ChargePhase>("idle");

  useEffect(() => {
    if (isCharging) {
      wasChargingRef.current = true;
      setPower(computeChargePower(remainingMs, effectiveDurationMs));
      setPhase("charging");
      return;
    }

    if (wasChargingRef.current) {
      wasChargingRef.current = false;
      setPhase("released");
      setPower(0);
    }
  }, [isCharging, remainingMs, effectiveDurationMs]);

  return { power, phase };
}
