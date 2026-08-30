import { describe, expect, it } from "vitest";

import {
  canLaunchIntervention,
  hasExactlyFourUsableOptions,
  normalizeFourOptions,
  publicIntervention,
  selectInterventionOption,
} from "@/lib/facilitation/interventions";
import type { FacilitationIntervention } from "@/types/jam";

function intervention(overrides: Partial<FacilitationIntervention> = {}): FacilitationIntervention {
  const options = normalizeFourOptions([
    { prompt: "What if screens were forbidden?" },
    { prompt: "How could this work entirely through physical interaction?" },
    { prompt: "What if the user never touched a device?" },
    { prompt: "What would this become before electricity existed?" },
  ]);

  return {
    id: "intervention-1",
    type: "bias_breaker",
    status: "draft",
    detectedBiasLabel: "Digital interface assumption",
    detectedBiasExplanation: "We seem to be assuming this needs a screen.",
    evidenceSummary: "Several ideas refer to apps and screens.",
    options,
    selectedOption: null,
    durationSeconds: 120,
    createdAt: "2026-08-30T00:00:00.000Z",
    launchedAt: null,
    completedAt: null,
    cancelledAt: null,
    ...overrides,
  };
}

describe("facilitation interventions", () => {
  it("requires exactly four distinct usable options", () => {
    expect(hasExactlyFourUsableOptions(intervention().options)).toBe(true);
    expect(
      hasExactlyFourUsableOptions(
        normalizeFourOptions([
          { prompt: "What if nobody owned it?" },
          { prompt: "What if nobody owned it?" },
          { prompt: "Imagine no ownership." },
          { prompt: "What if ownership disappeared?" },
        ]),
      ),
    ).toBe(false);
  });

  it("selection does not launch automatically", () => {
    const draft = intervention();
    const selected = selectInterventionOption(draft, "option_3");

    expect(selected?.prompt).toBe("What if the user never touched a device?");
    expect(draft.status).toBe("draft");
    expect(canLaunchIntervention({ intervention: draft, activeInterventionId: null })).toBe(false);
  });

  it("launch requires ready status and selected option", () => {
    const ready = intervention({
      status: "ready",
      selectedOption: intervention().options[2],
    });

    expect(canLaunchIntervention({ intervention: ready, activeInterventionId: null })).toBe(true);
    expect(canLaunchIntervention({ intervention: { ...ready, selectedOption: null }, activeInterventionId: null })).toBe(false);
  });

  it("prevents launching a second active intervention", () => {
    const ready = intervention({
      status: "ready",
      selectedOption: intervention().options[0],
    });

    expect(canLaunchIntervention({ intervention: ready, activeInterventionId: "other-active" })).toBe(false);
  });

  it("hides facilitator-only analysis from public snapshots", () => {
    const publicView = publicIntervention(intervention({ status: "active", selectedOption: intervention().options[0] }));

    expect(publicView.selectedOption?.prompt).toBe("What if screens were forbidden?");
    expect(publicView.options).toEqual([]);
    expect(publicView.detectedBiasExplanation).toBeNull();
  });
});
