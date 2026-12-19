import { describe, expect, test } from "bun:test";
import {
  SKILL_DEFINITIONS,
  consumeSkillCharge,
  createInitialSkillStates,
  stepSkills,
  tryActivateSkill,
} from "./skills";

describe("skills state logic", () => {
  test("activates fire arrows with 25 charges and 30s cooldown", () => {
    const initial = createInitialSkillStates()["fire-arrows"];
    const activated = tryActivateSkill(initial);

    expect(activated.remainingCharges).toBe(
      SKILL_DEFINITIONS["fire-arrows"].charges,
    );
    expect(activated.cooldownRemainingSec).toBe(
      SKILL_DEFINITIONS["fire-arrows"].cooldownSec,
    );

    // Ignored while on cooldown
    expect(tryActivateSkill(activated)).toEqual(activated);
  });

  test("consumes one charge per shot until empty", () => {
    const active = tryActivateSkill(createInitialSkillStates()["fire-arrows"]);
    const afterOne = consumeSkillCharge(active);
    expect(afterOne.didConsume).toBe(true);
    expect(afterOne.state.remainingCharges).toBe(24);

    const empty = { ...active, remainingCharges: 0 };
    const afterEmpty = consumeSkillCharge(empty);
    expect(afterEmpty.didConsume).toBe(false);
    expect(afterEmpty.state.remainingCharges).toBe(0);
  });

  test("counts down cooldown to zero cleanly for all skills", () => {
    const skills = createInitialSkillStates();
    skills["fire-arrows"] = tryActivateSkill(skills["fire-arrows"]);
    skills["double-shot"] = tryActivateSkill(skills["double-shot"]);

    const mid = stepSkills(skills, 10);
    expect(mid["fire-arrows"].cooldownRemainingSec).toBe(20);
    expect(mid["double-shot"].cooldownRemainingSec).toBe(10);

    const done = stepSkills(mid, 25);
    expect(done["fire-arrows"].cooldownRemainingSec).toBe(0);
    expect(done["double-shot"].cooldownRemainingSec).toBe(0);
  });
});
