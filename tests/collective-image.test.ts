import { describe, expect, it } from "vitest";

import {
  canShowCollectiveImageInPhase,
  initialVisualState,
  reduceVisualState,
  shouldCreateCollectiveImageCheckpoint,
  shouldGenerateFirstImage,
} from "@/lib/collective-image/state";

describe("Collective Image state", () => {
  it("is unavailable in SOLO so independent thinking stays unanchored", () => {
    expect(canShowCollectiveImageInPhase("solo")).toBe(false);
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "solo",
        activeParticipantCount: 8,
        contributingParticipantCount: 8,
        hasCurrentVersion: false,
      }),
    ).toBe(false);
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "solo",
        activeParticipantCount: 0,
        contributingParticipantCount: 0,
        hasCurrentVersion: false,
        force: true,
      }),
    ).toBe(false);
  });

  it("does nothing when disabled or paused", () => {
    expect(
      shouldGenerateFirstImage({
        enabled: false,
        paused: false,
        phase: "remix_1",
        activeParticipantCount: 8,
        contributingParticipantCount: 8,
        hasCurrentVersion: false,
      }),
    ).toBe(false);
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: true,
        phase: "remix_1",
        activeParticipantCount: 8,
        contributingParticipantCount: 8,
        hasCurrentVersion: false,
      }),
    ).toBe(false);
  });

  it("can create the first image after one contribution or from an organizer-forced prompt", () => {
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "remix_1",
        activeParticipantCount: 8,
        contributingParticipantCount: 0,
        hasCurrentVersion: false,
      }),
    ).toBe(false);
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "remix_1",
        activeParticipantCount: 8,
        contributingParticipantCount: 1,
        hasCurrentVersion: false,
      }),
    ).toBe(true);
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "remix_1",
        activeParticipantCount: 8,
        contributingParticipantCount: 1,
        hasCurrentVersion: false,
        force: true,
      }),
    ).toBe(true);
  });

  it("works for a one-person room", () => {
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "remix_1",
        activeParticipantCount: 1,
        contributingParticipantCount: 1,
        hasCurrentVersion: false,
      }),
    ).toBe(true);
    expect(
      shouldGenerateFirstImage({
        enabled: true,
        paused: false,
        phase: "remix_1",
        activeParticipantCount: 0,
        contributingParticipantCount: 0,
        hasCurrentVersion: false,
      }),
    ).toBe(false);
  });

  it("batches new input into one semantic delta for the next version", () => {
    const { visualState, visualDelta } = reduceVisualState({
      current: initialVisualState,
      now: "2026-08-29T00:00:00.000Z",
      contributions: [
        { text: "Make the waiting area into a moving library with shared books." },
        { text: "People travelling to the same place can form temporary communities." },
        { text: "Airport waiting could become a knowledge exchange between strangers." },
      ],
      feedback: [],
    });

    expect(visualDelta.add.length).toBeGreaterThan(1);
    expect(visualState.emergingThemes.join(" ")).toContain("library");
    expect(visualState.lastUpdatedAt).toBe("2026-08-29T00:00:00.000Z");
  });

  it("lets explicit image correction reduce unwanted assumptions", () => {
    const { visualState, visualDelta } = reduceVisualState({
      current: initialVisualState,
      now: "2026-08-29T00:00:00.000Z",
      contributions: [{ text: "A futuristic airport full of technology screens." }],
      feedback: [{ action: "LESS", text: "technology and screens" }],
    });

    expect(visualDelta.reduce).toContain("technology");
    expect(visualDelta.reduce).toContain("screens");
    expect(visualState.thingsToAvoid).toContain("technology");
  });

  it("stores sparse checkpoints instead of every live frame", () => {
    expect(shouldCreateCollectiveImageCheckpoint(1, 5)).toBe(true);
    expect(shouldCreateCollectiveImageCheckpoint(2, 5)).toBe(false);
    expect(shouldCreateCollectiveImageCheckpoint(5, 5)).toBe(true);
    expect(shouldCreateCollectiveImageCheckpoint(6, 5)).toBe(false);
    expect(shouldCreateCollectiveImageCheckpoint(6, 5, true)).toBe(true);
  });
});
