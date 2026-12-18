import { describe, expect, test } from "bun:test";
import {
  BUFF_DEFINITIONS,
  applyBuff,
  collectOverlappingBuffs,
  formatBuffRemainingTime,
  getEffectiveChargeDurationMs,
  stepActiveBuffs,
  type ActiveBuff,
  type GroundBuff,
} from "./buffs";

describe("buffs state logic", () => {
  test("applies a new buff and refreshes duration when already active", () => {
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
  });

  test("collects ground buffs within pickup radius and leaves others untouched", () => {
    const groundBuffs: GroundBuff[] = [
      { id: "speed-1", type: "speed", x: 150 },
      { id: "health-1", type: "health", x: 400 },
    ];

    const result = collectOverlappingBuffs(100, 112, groundBuffs, []);
    expect(result.collectedTypes).toEqual(["speed"]);
    expect(result.remainingGroundBuffs).toEqual([groundBuffs[1]!]);
    expect(result.activeBuffs.map((buff) => buff.type)).toEqual(["speed"]);
  });

  test("decrements active buffs and drops expired ones", () => {
    const active: ActiveBuff[] = [
      { type: "speed", remainingSec: 0.5, durationSec: 10 },
      { type: "health", remainingSec: 5, durationSec: 12 },
    ];

    const stepped = stepActiveBuffs(active, 1);
    expect(stepped).toEqual([
      { type: "health", remainingSec: 4, durationSec: 12 },
    ]);
  });

  test("reduces charge duration when speed buff is active", () => {
    expect(getEffectiveChargeDurationMs(1200, [])).toBe(1200);
    expect(
      getEffectiveChargeDurationMs(1200, [
        { type: "health", remainingSec: 5, durationSec: 12 },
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
