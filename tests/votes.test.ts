import { describe, expect, it } from "vitest";

import { canAddPick, getRemainingPicks } from "@/lib/jam/votes";

describe("three-pick rule", () => {
  it("prevents duplicate votes for the same direction", () => {
    expect(canAddPick(["direction-a"], "direction-a")).toBe(false);
  });

  it("prevents more than three picks", () => {
    expect(canAddPick(["a", "b", "c"], "d")).toBe(false);
    expect(getRemainingPicks(["a", "b", "c"])).toBe(0);
  });

  it("allows a new pick while picks remain", () => {
    expect(canAddPick(["a", "b"], "c")).toBe(true);
    expect(getRemainingPicks(["a", "b"])).toBe(1);
  });
});
