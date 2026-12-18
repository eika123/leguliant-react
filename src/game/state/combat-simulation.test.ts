import { describe, expect, test } from "bun:test";
import { ELVEN_LONGBOW_CONFIG } from "../canvas/archer-renderer";
import { STRIDE_LENGTH_PX } from "../canvas/run-cycle";
import {
  ARROW_PHYSICS_CONFIG,
  BLOOD_SPLATTER_CONFIG,
  DAMAGE_NUMBER_CONFIG,
  MELEE_ATTACK_CONFIG,
  WALK_PHASE_CONFIG,
  advanceWalkPhase,
  calculateAimAngle,
  createArrow,
  createBloodSplatter,
  createDamageNumber,
  createInitialMeleeAttackState,
  detectArrowHit,
  detectArrowHitZone,
  detectMeleeHits,
  doHitboxesOverlap,
  getFigureHitboxes,
  getMeleeHitbox,
  isPointInHitbox,
  mapClientPointToCanvas,
  stepArrows,
  stepBloodParticles,
  stepDamageNumbers,
  stepMeleeAttack,
  tryStartMeleeAttack,
  type Arrow,
  type ArrowTarget,
  type FigureHitboxes,
} from "./combat-simulation";

const SAMPLE_HITBOXES: FigureHitboxes = {
  head: { x: 200, y: 100, width: 30, height: 30 },
  body: { x: 195, y: 130, width: 40, height: 70 },
};

const SAMPLE_TARGET: ArrowTarget = {
  id: "orc-1",
  x: 195,
  y: 100,
  hitboxes: SAMPLE_HITBOXES,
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

  test("picks the first overlapping target in order when enemies overlap", () => {
    const secondTarget: ArrowTarget = {
      id: "troll-1",
      x: 195,
      y: 100,
      hitboxes: SAMPLE_HITBOXES,
    };

    const hit = detectArrowHit({ x: 210, y: 115 }, [
      SAMPLE_TARGET,
      secondTarget,
    ]);
    expect(hit?.target.id).toBe("orc-1");
    expect(hit?.hitZone).toBe("head");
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
    expect(fullArrow.attachedTargetId).toBeNull();
  });

  test("attaches stuck arrows to moving targets and drops them if the target dies", () => {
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
      isFireArrow: false,
      attachedTargetId: null,
      attachedOffsetX: 0,
      attachedOffsetY: 0,
    };

    const impactStep = stepArrows([flyingArrow], 0.05, 640, 300, [
      SAMPLE_TARGET,
    ]);
    expect(impactStep.arrows.length).toBe(1);
    const stuckArrow = impactStep.arrows[0]!;
    expect(stuckArrow.isStuck).toBe(true);
    expect(stuckArrow.hitZone).toBe("head");
    expect(stuckArrow.attachedTargetId).toBe("orc-1");
    expect(impactStep.hitEvents).toEqual([
      {
        arrowId: 7,
        targetId: "orc-1",
        hitZone: "head",
        impactPower: 0.85,
        isFireArrow: false,
      },
    ]);

    const movedTarget: ArrowTarget = {
      ...SAMPLE_TARGET,
      x: SAMPLE_TARGET.x - 30,
    };
    const followStep = stepArrows(impactStep.arrows, 0.1, 640, 300, [
      movedTarget,
    ]);
    expect(followStep.hitEvents).toEqual([]);
    expect(followStep.arrows[0]!.x).toBeCloseTo(stuckArrow.x - 30, 5);
    expect(followStep.arrows[0]!.stuckElapsedSec).toBeCloseTo(0.1, 5);

    const orphanedStep = stepArrows(followStep.arrows, 0.1, 640, 300, []);
    expect(orphanedStep.arrows).toEqual([]);
  });

  test("sticks arrows to groundY, expires them, and removes off-screen arrows", () => {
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
      isFireArrow: false,
      attachedTargetId: null,
      attachedOffsetX: 0,
      attachedOffsetY: 0,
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
      [SAMPLE_TARGET],
    );
    expect(result.arrows.length).toBe(1);
    expect(result.arrows[0]!.y).toBe(300);
    expect(result.arrows[0]!.isStuck).toBe(true);
    expect(result.hitEvents).toEqual([]);

    const expiredStep = stepArrows(
      result.arrows,
      ARROW_PHYSICS_CONFIG.stuckLifetimeSec,
      640,
      300,
      [SAMPLE_TARGET],
    );
    expect(expiredStep.arrows).toEqual([]);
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

  test("creates, rises, and expires floating damage numbers", () => {
    const crit = createDamageNumber(1, 120, 400, 200, true, 0);
    expect(crit.y).toBe(200 - DAMAGE_NUMBER_CONFIG.spawnOffsetAboveHeadPx);
    expect(crit.velocityX).toBe(0);
    expect(crit.lifetimeSec).toBe(DAMAGE_NUMBER_CONFIG.critLifetimeSec);

    const moved = stepDamageNumbers([crit], 0.1);
    expect(moved.length).toBe(1);
    expect(moved[0]!.y).toBeLessThan(crit.y);

    const expired = stepDamageNumbers(moved, crit.lifetimeSec);
    expect(expired).toEqual([]);
  });

  test("alternates twin-blade melee stabs, respects cooldown, and detects overlapping targets", () => {
    const idle = createInitialMeleeAttackState();
    const firstStab = tryStartMeleeAttack(idle);
    expect(firstStab.isActive).toBe(true);
    expect(firstStab.bladeSide).toBe("back");

    // Ignored while active
    expect(tryStartMeleeAttack(firstStab)).toEqual(firstStab);

    const finishedFirst = stepMeleeAttack(
      firstStab,
      MELEE_ATTACK_CONFIG.durationSec,
    );
    expect(finishedFirst.isActive).toBe(false);
    expect(finishedFirst.cooldownRemainingSec).toBeGreaterThan(0);

    const cooledDown = stepMeleeAttack(
      finishedFirst,
      MELEE_ATTACK_CONFIG.cooldownSec,
    );
    const secondStab = tryStartMeleeAttack(cooledDown);
    expect(secondStab.isActive).toBe(true);
    expect(secondStab.bladeSide).toBe("front");

    const stabBox = getMeleeHitbox(80, 100, 112, 160);
    expect(doHitboxesOverlap(stabBox, SAMPLE_HITBOXES.body)).toBe(true);
    expect(detectMeleeHits(stabBox, [SAMPLE_TARGET])).toEqual(["orc-1"]);
  });

  test("spawns directional blood splatter droplets, grounds them at groundY, and expires stains", () => {
    const droplets = createBloodSplatter(300, 290, 1, () => 0.5);
    expect(droplets.length).toBe(BLOOD_SPLATTER_CONFIG.particleCount);
    expect(droplets[0]!.velocityX).toBeGreaterThan(0);

    const airborne = stepBloodParticles(droplets, 0.05, 500);
    expect(airborne.length).toBe(droplets.length);
    expect(airborne[0]!.isGrounded).toBe(false);

    const grounded = stepBloodParticles(droplets, 0.4, 300);
    expect(grounded.every((particle) => particle.isGrounded)).toBe(true);

    const expired = stepBloodParticles(
      grounded,
      BLOOD_SPLATTER_CONFIG.groundStainLifetimeSec + 1,
      300,
    );
    expect(expired).toEqual([]);
  });
});
