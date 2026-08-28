export const JAM_PHASES = [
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
] as const;

export type JamPhase = (typeof JAM_PHASES)[number];

export const DURATION_MODES = ["5_min", "10_min", "15_min"] as const;

export type DurationMode = (typeof DURATION_MODES)[number];

export type ParticipantRole = "host" | "participant";

export type JamView = "control" | "stage" | "play" | "results";

export type JamRoom = {
  id: string;
  code: string;
  challenge: string;
  phase: JamPhase;
  phaseVersion: number;
  phaseStartedAt: string | null;
  phaseEndsAt: string | null;
  isPaused: boolean;
  durationMode: DurationMode;
  createdAt: string;
  endedAt: string | null;
};

export type LobbyParticipant = {
  id: string;
  nickname: string;
  role: ParticipantRole;
  joinedAt: string;
  lastSeenAt: string | null;
};

export type JamSnapshot = {
  room: JamRoom;
  participants: LobbyParticipant[];
  participant: LobbyParticipant | null;
  remixPrompt: {
    contributionId: string;
    text: string;
    moveId: string;
    moveLabel: string;
    moveInstruction: string;
  } | null;
  counts: {
    participants: number;
    hosts: number;
    total: number;
    contributions: number;
    currentPhaseContributions: number;
    submittedParticipants: number;
  };
  serverNow: string;
};

export type PresenceMember = {
  participantId: string;
  nickname: string;
  role: ParticipantRole;
  onlineAt: string;
};
