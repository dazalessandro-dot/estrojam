import { describe, expect, it } from "vitest";

import { assertTransition, canStartFromPhase, canTransition, getNextPhase } from "@/lib/jam/state-machine";

describe("Jam state machine", () => {
  it("allows only the deterministic next phase", () => {
    expect(getNextPhase("lobby")).toBe("solo");
    expect(canTransition("lobby", "solo")).toBe(true);
    expect(canTransition("lobby", "remix_1")).toBe(false);
    expect(canTransition("result", "ended")).toBe(true);
    expect(getNextPhase("ended")).toBeNull();
  });

  it("throws for invalid jumps", () => {
    expect(() => assertTransition("solo", "pick")).toThrow("Invalid Jam phase transition");
  });

  it("starts only from lobby", () => {
    expect(canStartFromPhase("lobby")).toBe(true);
    expect(canStartFromPhase("solo")).toBe(false);
    expect(canStartFromPhase("ended")).toBe(false);
  });
});
