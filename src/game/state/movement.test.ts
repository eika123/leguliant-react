import { describe, expect, test } from "bun:test";
import {
  ARCHER_RIGHT_MARGIN_PX,
  MAX_FRAME_DELTA_SEC,
  MOVE_SPEED_PX_PER_SEC,
  computeChargePower,
  getMoveDirection,
  limitFrameDeltaSec,
  stepArcherX,
  stepRemainingTimeMs,
} from "./movement";

describe("movement and charge helpers", () => {
  test("computes horizontal move direction and cancels opposing keys", () => {
    expect(getMoveDirection(false, false)).toBe(0);
    expect(getMoveDirection(true, true)).toBe(0);
    expect(getMoveDirection(true, false)).toBe(-1);
    expect(getMoveDirection(false, true)).toBe(1);
  });

  test("limits frame delta to MAX_FRAME_DELTA_SEC and never goes negative", () => {
    expect(limitFrameDeltaSec(16)).toBeCloseTo(0.016, 5);
    expect(limitFrameDeltaSec(500)).toBe(MAX_FRAME_DELTA_SEC);
    expect(limitFrameDeltaSec(-20)).toBe(0);
  });

  test("steps archerX within stage boundaries", () => {
    const stageWidthPx = 640;
    const maxArcherX = stageWidthPx - ARCHER_RIGHT_MARGIN_PX;

    expect(stepArcherX(100, 1, 0.1, stageWidthPx)).toBeCloseTo(
      100 + MOVE_SPEED_PX_PER_SEC * 0.1,
      5,
    );
    expect(stepArcherX(100, -1, 0.1, stageWidthPx)).toBeCloseTo(
      100 - MOVE_SPEED_PX_PER_SEC * 0.1,
      5,
    );
    expect(stepArcherX(5, -1, 1, stageWidthPx)).toBe(0);
    expect(stepArcherX(maxArcherX - 5, 1, 1, stageWidthPx)).toBe(maxArcherX);
    expect(stepArcherX(123, 0, 1, stageWidthPx)).toBe(123);
  });

  test("steps remaining countdown time without going below zero", () => {
    expect(stepRemainingTimeMs(1000, 250)).toBe(750);
    expect(stepRemainingTimeMs(100, 250)).toBe(0);
    expect(stepRemainingTimeMs(500, -50)).toBe(500);
  });

  test("computes bounded charge power and handles zero duration as instant draw", () => {
    expect(computeChargePower(1200, 1200)).toBe(0);
    expect(computeChargePower(600, 1200)).toBeCloseTo(0.5, 5);
    expect(computeChargePower(0, 1200)).toBe(1);
    expect(computeChargePower(-100, 1200)).toBe(1);
    expect(computeChargePower(1500, 1200)).toBe(0);
    expect(computeChargePower(100, 0)).toBe(1);
  });
});
