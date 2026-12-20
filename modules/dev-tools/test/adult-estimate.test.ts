import { expect, test } from "vitest";
import { bmr } from "../src/engine/more2";

const example = { weightKg: 65, heightCm: 165, sex: "female" as const, activity: 1.375 };

test("the calorie estimator accepts only the stated age range in whole years", () => {
  for (const age of [17, 18.5, 101, NaN]) {
    expect(() => bmr({ ...example, age })).toThrow(/18 to 100/);
  }
  for (const age of [18, 100]) expect(bmr({ ...example, age }).maintenance).toBeGreaterThan(0);
});
