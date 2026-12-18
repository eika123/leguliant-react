import { describe, expect, test } from "bun:test";
import {
  BUFF_DEFINITIONS,
  applyBuff,
  calculateRegenHeal,
  collectOverlappingBuffs,
  formatBuffRemainingTime,
  getEffectiveChargeDurationMs,
  stepActiveBuffs,
  type ActiveBuff,
  type GroundBuff,
} from "./buffs";

describe("buffs state logic", () => {
  test("applies timed buffs, refreshes duplicates, and ignores instant buffs in active list", () => {
    const first = applyBuff([], "speed");
    expect(first).toEqual([
      {
        type: "speed",
        remainingSec: BUFF_DEFINITIONS.speed.durationSec,
        durationSec: BUFF_DEFINITIONS.speed.durationSec,
      },
    ]);

    const partiallyExpired: ActiveBuff[] = [
      { type: "speed", remainingSec: 2, durationSec: 10 },
    ];
    const refreshed = applyBuff(partiallyExpired, "speed");
    expect(refreshed.length).toBe(1);
    expect(refreshed[0]!.remainingSec).toBe(BUFF_DEFINITIONS.speed.durationSec);

    // Instant health pickup should not show up as an active buff
    expect(applyBuff([], "health")).toEqual([]);
  });

  test("collects ground buffs within pickup radius and separates instant heal from timed buffs", () => {
    const groundBuffs: GroundBuff[] = [
      { id: "health-1", type: "health", x: 150 },
      { id: "regen-1", type: "regen", x: 160 },
      { id: "speed-1", type: "speed", x: 400 },
    ];

    const result = collectOverlappingBuffs(100, 112, groundBuffs, []);
    expect(result.collectedTypes).toEqual(["health", "regen"]);
    expect(result.instantHealAmount).toBe(
      BUFF_DEFINITIONS.health.instantHealAmount ?? 0,
    );
    expect(result.remainingGroundBuffs).toEqual([groundBuffs[2]!]);
    expect(result.activeBuffs.map((buff) => buff.type)).toEqual(["regen"]);
  });

  test("decrements active buffs and drops expired ones", () => {
    const active: ActiveBuff[] = [
      { type: "speed", remainingSec: 0.5, durationSec: 10 },
      { type: "regen", remainingSec: 5, durationSec: 10 },
    ];

    const stepped = stepActiveBuffs(active, 1);
    expect(stepped).toEqual([
      { type: "regen", remainingSec: 4, durationSec: 10 },
    ]);
  });

  test("calculates heal-over-time proportional to remaining duration", () => {
    const regen: ActiveBuff[] = [
      { type: "regen", remainingSec: 0.5, durationSec: 10 },
    ];
    expect(calculateRegenHeal(regen, 0.25)).toBeCloseTo(
      (BUFF_DEFINITIONS.regen.healPerSec ?? 0) * 0.25,
      5,
    );
    expect(calculateRegenHeal(regen, 2)).toBeCloseTo(
      (BUFF_DEFINITIONS.regen.healPerSec ?? 0) * 0.5,
      5,
    );
  });

  test("reduces charge duration when speed buff is active", () => {
    expect(getEffectiveChargeDurationMs(1200, [])).toBe(1200);
    expect(
      getEffectiveChargeDurationMs(1200, [
        { type: "regen", remainingSec: 5, durationSec: 10 },
      ]),
    ).toBe(1200);
    expect(
      getEffectiveChargeDurationMs(1200, [
        { type: "speed", remainingSec: 5, durationSec: 10 },
      ]),
    ).toBe(600);
  });

  test("formats remaining time in WoW-style whole seconds", () => {
    expect(formatBuffRemainingTime(9.2)).toBe("10s");
    expect(formatBuffRemainingTime(0.1)).toBe("1s");
  });
});
