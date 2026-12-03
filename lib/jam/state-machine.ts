import type { JamPhase } from "@/types/jam";

export const phaseSequence: JamPhase[] = [
  "lobby",
  "solo",
  "remix_1",
  "remix_2",
  "remix_3",
  "shape",
  "gallery",
  "pick",
  "result",
  "ended",
];

export const phaseLabels: Record<JamPhase, string> = {
  lobby: "Lobby",
  solo: "Go wide",
  remix_1: "Remix",
  remix_2: "Remix",
  remix_3: "Remix",
  shape: "Shape",
  gallery: "Look up",
  pick: "Pick",
  result: "Result",
  ended: "Ended",
};

export function getNextPhase(phase: JamPhase): JamPhase | null {
  const index = phaseSequence.indexOf(phase);
  if (index < 0 || index === phaseSequence.length - 1) {
    return null;
  }

  return phaseSequence[index + 1];
}

export function getFinishPhase(phase: JamPhase): JamPhase | null {
  return phase === "lobby" || phase === "ended" ? null : "ended";
}

export function canTransition(from: JamPhase, to: JamPhase): boolean {
  return getNextPhase(from) === to;
}

export function assertTransition(from: JamPhase, to: JamPhase) {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid Jam phase transition: ${from} -> ${to}`);
  }
}

export function canStartFromPhase(phase: JamPhase): boolean {
  return phase === "lobby";
}

export function isActivePhase(phase: JamPhase): boolean {
  return phase !== "lobby" && phase !== "ended";
}

export function isSoloPlaceholderPhase(phase: JamPhase): boolean {
  return phase === "solo";
}
