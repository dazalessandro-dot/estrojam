import type { DurationMode, JamPhase } from "@/types/jam";

const soloSecondsByDuration: Record<DurationMode, number> = {
  "5_min": 60,
  "10_min": 120,
  "15_min": 180,
};

export function getPhaseDurationSeconds(phase: JamPhase, durationMode: DurationMode): number | null {
  if (phase === "solo" || phase === "remix_1" || phase === "remix_2" || phase === "remix_3") {
    return soloSecondsByDuration[durationMode];
  }

  return null;
}

export function addSeconds(date: Date, seconds: number) {
  return new Date(date.getTime() + seconds * 1000);
}

export function getRemainingSeconds(phaseEndsAt: string | null, now = new Date()) {
  if (!phaseEndsAt) {
    return null;
  }

  return Math.max(0, Math.ceil((new Date(phaseEndsAt).getTime() - now.getTime()) / 1000));
}

export function formatTimer(totalSeconds: number | null) {
  if (totalSeconds === null) {
    return "--:--";
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}
