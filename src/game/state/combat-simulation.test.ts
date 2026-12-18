import { describe, expect, test } from "bun:test";
import { ELVEN_LONGBOW_CONFIG } from "../canvas/archer-renderer";
import { STRIDE_LENGTH_PX } from "../canvas/run-cycle";
import {
  ARROW_PHYSICS_CONFIG,
  ORC_TARGET_ID,
  WALK_PHASE_CONFIG,
  advanceWalkPhase,
  calculateAimAngle,
  createArrow,
  detectArrowHitZone,
  getFigureHitboxes,
  isPointInHitbox,
  mapClientPointToCanvas,
  stepArrows,
  type Arrow,
  type FigureHitboxes,
} from "./combat-simulation";

const SAMPLE_HITBOXES: FigureHitboxes = {
  head: { x: 200, y: 100, width: 30, height: 30 },
  body: { x: 195, y: 130, width: 40, height: 70 },
};

describe("combat-simulation", () => {
  test("computes figure hitboxes and prioritizes head over body", () => {
    const hitboxes = getFigureHitboxes(500, 200, 90, 140, 330);
    expect(hitboxes.head.width).toBeCloseTo(18, 5);
    expect(hitboxes.body.y).toBeCloseTo(
      hitboxes.head.y + hitboxes.head.height,
      5,
    );
    expect(hitboxes.body.y + hitboxes.body.height).toBeCloseTo(330, 5);

    expect(isPointInHitbox({ x: 210, y: 110 }, SAMPLE_HITBOXES.head)).toBe(
      true,
    );
    expect(detectArrowHitZone({ x: 210, y: 130 }, SAMPLE_HITBOXES)).toBe(
      "head",
    );
    expect(detectArrowHitZone({ x: 210, y: 160 }, SAMPLE_HITBOXES)).toBe(
      "body",
    );
    expect(detectArrowHitZone({ x: 10, y: 10 }, SAMPLE_HITBOXES)).toBeNull();
  });

  test("clamps backward aim targets to forward vertical direction", () => {
    const origin = { x: 100, y: 100 };
    expect(calculateAimAngle(origin, { x: 200, y: 100 })).toBeCloseTo(0, 5);
    expect(calculateAimAngle(origin, { x: 50, y: 50 })).toBeCloseTo(
      -Math.PI / 2,
      5,
    );
    expect(calculateAimAngle(origin, { x: 50, y: 150 })).toBeCloseTo(
      Math.PI / 2,
      5,
    );
  });

  test("creates arrows with bounded impactPower and scaled velocity", () => {
    const lowArrow = createArrow(1, 24, 260, 0, 0, ELVEN_LONGBOW_CONFIG);
    const fullArrow = createArrow(2, 24, 260, 0, 1.5, ELVEN_LONGBOW_CONFIG);

    expect(lowArrow.impactPower).toBe(ARROW_PHYSICS_CONFIG.minChargePower);
    expect(fullArrow.impactPower).toBe(1);
    expect(fullArrow.velocityX).toBeGreaterThan(lowArrow.velocityX);
    expect(fullArrow.velocityY).toBeCloseTo(0, 5);
    expect(fullArrow.isStuck).toBe(false);
  });

  test("steps arrows, emits hit event once on target impact, and expires stuck arrows", () => {
    const flyingArrow: Arrow = {
      id: 7,
      x: 190,
      y: 115,
      velocityX: 400,
      velocityY: 0,
      angleRad: 0,
      impactPower: 0.85,
      isStuck: false,
      stuckElapsedSec: 0,
      hitZone: null,
    };

    const impactStep = stepArrows(
      [flyingArrow],
      0.05,
      640,
      300,
      ORC_TARGET_ID,
      SAMPLE_HITBOXES,
    );
    expect(impactStep.arrows.length).toBe(1);
    expect(impactStep.arrows[0]!.isStuck).toBe(true);
    expect(impactStep.arrows[0]!.hitZone).toBe("head");
    expect(impactStep.hitEvents).toEqual([
      {
        arrowId: 7,
        targetId: ORC_TARGET_ID,
        hitZone: "head",
        impactPower: 0.85,
      },
    ]);

    const stuckFollowUp = stepArrows(
      impactStep.arrows,
      0.1,
      640,
      300,
      ORC_TARGET_ID,
      SAMPLE_HITBOXES,
    );
    expect(stuckFollowUp.hitEvents).toEqual([]);
    expect(stuckFollowUp.arrows[0]!.stuckElapsedSec).toBeCloseTo(0.1, 5);

    const expiredStep = stepArrows(
      stuckFollowUp.arrows,
      ARROW_PHYSICS_CONFIG.stuckLifetimeSec,
      640,
      300,
      ORC_TARGET_ID,
      SAMPLE_HITBOXES,
    );
    expect(expiredStep.arrows).toEqual([]);
  });

  test("sticks arrows to groundY and removes off-screen arrows", () => {
    const groundArrow: Arrow = {
      id: 1,
      x: 100,
      y: 295,
      velocityX: 0,
      velocityY: 200,
      angleRad: Math.PI / 2,
      impactPower: 0.5,
      isStuck: false,
      stuckElapsedSec: 0,
      hitZone: null,
    };
    const offScreenArrow: Arrow = {
      ...groundArrow,
      id: 2,
      x: 900,
      y: 50,
    };

    const result = stepArrows(
      [groundArrow, offScreenArrow],
      0.1,
      640,
      300,
      ORC_TARGET_ID,
      SAMPLE_HITBOXES,
    );
    expect(result.arrows.length).toBe(1);
    expect(result.arrows[0]!.y).toBe(300);
    expect(result.arrows[0]!.isStuck).toBe(true);
    expect(result.hitEvents).toEqual([]);
  });

  test("advances walk phase by distance moved with fallback cadence and resets when stopped", () => {
    expect(advanceWalkPhase(0.4, 20, 0, 0.016)).toBe(0);
    expect(advanceWalkPhase(0.1, STRIDE_LENGTH_PX / 2, 1, 0.016)).toBeCloseTo(
      0.6,
      5,
    );
    expect(advanceWalkPhase(0, 0, 1, 0.1)).toBeCloseTo(
      0.1 * WALK_PHASE_CONFIG.fallbackCyclesPerSec,
      5,
    );
  });

  test("maps CSS-scaled and bordered client coordinates into logical canvas pixels", () => {
    const point = mapClientPointToCanvas(
      124,
      216,
      {
        rectLeft: 100,
        rectTop: 200,
        rectWidth: 648,
        rectHeight: 488,
        offsetWidth: 324,
        offsetHeight: 244,
        clientLeft: 2,
        clientTop: 2,
        clientWidth: 320,
        clientHeight: 240,
      },
      640,
      480,
    );

    expect(point.x).toBeCloseTo(20, 5);
    expect(point.y).toBeCloseTo(12, 5);
  });
});
