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

export type CollectiveImageStatus = "waiting" | "ready" | "processing" | "error";

export type CollectiveImageFeedbackAction = "ADD" | "REMOVE" | "MORE" | "LESS" | "WRONG_DIRECTION";

export type VisualState = {
  coreIdea: string | null;
  setting: string[];
  actors: string[];
  objects: string[];
  actions: string[];
  spatialQualities: string[];
  materials: string[];
  atmosphere: string[];
  emergingThemes: string[];
  tensions: string[];
  desiredChanges: string[];
  thingsToAvoid: string[];
  ambiguities: string[];
  lastUpdatedAt: string | null;
};

export type VisualDelta = {
  add: string[];
  reduce: string[];
  emphasize: string[];
  avoid: string[];
  note: string;
};

export type CollectiveImageVersion = {
  id: string;
  versionNumber: number;
  imageUrl: string;
  visualStateSnapshot: VisualState;
  visualDelta: VisualDelta;
  sourceContributionIds: string[];
  sourceFeedbackIds: string[];
  model: string;
  generationKind: "generation" | "edit" | "placeholder";
  createdAt: string;
};

export type CollectiveImageState = {
  enabled: boolean;
  paused: boolean;
  visibleOnStage: boolean;
  status: CollectiveImageStatus;
  currentVersionId: string | null;
  currentVersion: CollectiveImageVersion | null;
  versions: CollectiveImageVersion[];
  visualState: VisualState;
  lastError: string | null;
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
  collectiveImage: CollectiveImageState;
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
