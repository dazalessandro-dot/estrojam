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
  frameNumber: number | null;
  imageUrl: string;
  storagePath: string | null;
  visualStateSnapshot: VisualState;
  visualDelta: VisualDelta;
  sourceContributionIds: string[];
  sourceFeedbackIds: string[];
  sourceFieldSubmissionIds: string[];
  model: string;
  provider: string;
  generationKind: "initial" | "evolve" | "placeholder" | "generation" | "edit";
  createdAt: string;
};

export type CollectiveImageState = {
  enabled: boolean;
  paused: boolean;
  visibleOnStage: boolean;
  status: CollectiveImageStatus;
  currentVersionId: string | null;
  currentVersion: CollectiveImageVersion | null;
  liveImageUrl: string | null;
  liveFrameNumber: number;
  liveImageUpdatedAt: string | null;
  versions: CollectiveImageVersion[];
  visualState: VisualState;
  lastError: string | null;
};

export type FacilitationInterventionType = "bias_breaker" | "field_inject";

export type InterventionStatus = "draft" | "ready" | "active" | "completed" | "cancelled";

export type FacilitationOption = {
  id: string;
  prompt: string;
  type?: string;
  rationaleForFacilitator?: string;
};

export type FacilitationIntervention = {
  id: string;
  type: FacilitationInterventionType;
  status: InterventionStatus;
  detectedBiasLabel: string | null;
  detectedBiasExplanation: string | null;
  evidenceSummary: string | null;
  options: FacilitationOption[];
  selectedOption: FacilitationOption | null;
  durationSeconds: number;
  createdAt: string;
  launchedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
};

export type FieldInjectSubmission = {
  id: string;
  interventionId: string;
  imageUrl: string;
  explanation: string;
  creativePrinciple: {
    principle?: string;
    keywords?: string[];
  };
  createdAt: string;
};

export type FacilitationState = {
  active: FacilitationIntervention | null;
  history: FacilitationIntervention[];
  drafts: FacilitationIntervention[];
  fieldSubmissions: FieldInjectSubmission[];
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
  facilitation: FacilitationState;
  resultContributions?: Array<{ id: string; phase: JamPhase; text: string; moveId: string | null; parentIds: string[] }>;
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
