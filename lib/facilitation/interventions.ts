import type { FacilitationIntervention, FacilitationOption } from "@/types/jam";

export function normalizeFourOptions(options: Array<Omit<FacilitationOption, "id"> & { id?: string }>) {
  return options.slice(0, 4).map((option, index) => ({
    id: option.id ?? `option_${index + 1}`,
    prompt: option.prompt.trim(),
    type: option.type?.trim() || undefined,
    rationaleForFacilitator: option.rationaleForFacilitator?.trim() || undefined,
  }));
}

export function hasExactlyFourUsableOptions(options: FacilitationOption[]) {
  const prompts = options.map((option) => option.prompt.trim()).filter(Boolean);
  return prompts.length === 4 && new Set(prompts.map((prompt) => prompt.toLowerCase())).size === 4;
}

export function selectInterventionOption(intervention: FacilitationIntervention, optionId: string) {
  return intervention.options.find((option) => option.id === optionId) ?? null;
}

export function canLaunchIntervention(args: {
  intervention: Pick<FacilitationIntervention, "status" | "selectedOption">;
  activeInterventionId: string | null;
}) {
  return (
    args.intervention.status === "ready" &&
    Boolean(args.intervention.selectedOption) &&
    (!args.activeInterventionId || args.activeInterventionId === (args.intervention as { id?: string }).id)
  );
}

export function publicIntervention(intervention: FacilitationIntervention): FacilitationIntervention {
  return {
    ...intervention,
    detectedBiasLabel: null,
    detectedBiasExplanation: null,
    evidenceSummary: null,
    options: [],
  };
}
