import { describe, expect, it } from "vitest";

import { canControlRoom, canPlayRoom } from "@/lib/jam/permissions";
import type { JamRoom, LobbyParticipant } from "@/types/jam";

const room: JamRoom = {
  id: "room-1",
  code: "K7M4",
  challenge: "How might we make airport waiting valuable?",
  phase: "lobby",
  phaseVersion: 0,
  phaseStartedAt: null,
  phaseEndsAt: null,
  isPaused: false,
  durationMode: "10_min",
  createdAt: new Date().toISOString(),
  endedAt: null,
};

const host: LobbyParticipant = {
  id: "host-1",
  nickname: "Host",
  role: "host",
  joinedAt: new Date().toISOString(),
  lastSeenAt: null,
};

const participant: LobbyParticipant = {
  id: "participant-1",
  nickname: "Maya",
  role: "participant",
  joinedAt: new Date().toISOString(),
  lastSeenAt: null,
};

describe("Jam permissions", () => {
  it("keeps phase control host-only", () => {
    expect(canControlRoom(room, host)).toBe(true);
    expect(canControlRoom(room, participant)).toBe(false);
    expect(canControlRoom(room, null)).toBe(false);
  });

  it("keeps play access participant-only", () => {
    expect(canPlayRoom(room, participant)).toBe(true);
    expect(canPlayRoom(room, host)).toBe(false);
    expect(canPlayRoom(room, null)).toBe(false);
  });

  it("blocks controls after the room ends", () => {
    expect(canControlRoom({ ...room, endedAt: new Date().toISOString() }, host)).toBe(false);
  });
});
