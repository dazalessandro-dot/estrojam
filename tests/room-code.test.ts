import { describe, expect, it } from "vitest";

import { generateRoomCode, normalizeRoomCode } from "@/lib/jam/room-code";

describe("room codes", () => {
  it("normalizes pasted room codes", () => {
    expect(normalizeRoomCode(" k7 m4 ")).toBe("K7M4");
  });

  it("avoids visually ambiguous characters", () => {
    for (let index = 0; index < 100; index += 1) {
      expect(generateRoomCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    }
  });
});
