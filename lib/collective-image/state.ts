import type { CollectiveImageFeedbackAction, JamPhase, VisualDelta, VisualState } from "@/types/jam";

export const initialVisualState: VisualState = {
  coreIdea: null,
  setting: [],
  actors: [],
  objects: [],
  actions: [],
  spatialQualities: [],
  materials: [],
  atmosphere: [],
  emergingThemes: [],
  tensions: [],
  desiredChanges: [],
  thingsToAvoid: [],
  ambiguities: [],
  lastUpdatedAt: null,
};

export const collectiveImageAllowedPhases: JamPhase[] = [
  "remix_1",
  "remix_2",
  "remix_3",
  "shape",
  "gallery",
  "pick",
  "result",
];

const stopWords = new Set([
  "about",
  "after",
  "again",
  "also",
  "come",
  "could",
  "della",
  "delle",
  "from",
  "have",
  "into",
  "less",
  "make",
  "more",
  "people",
  "should",
  "that",
  "their",
  "there",
  "this",
  "through",
  "with",
]);

export function canShowCollectiveImageInPhase(phase: JamPhase) {
  return collectiveImageAllowedPhases.includes(phase);
}

export function shouldCreateCollectiveImageCheckpoint(frameNumber: number, everyFrames = 5, force = false) {
  if (force) {
    return true;
  }

  if (!Number.isFinite(frameNumber) || frameNumber < 1) {
    return false;
  }

  const interval = Number.isFinite(everyFrames) && everyFrames > 0 ? everyFrames : 5;

  return frameNumber === 1 || frameNumber % interval === 0;
}

export function shouldGenerateFirstImage(args: {
  enabled: boolean;
  paused: boolean;
  phase: JamPhase;
  activeParticipantCount: number;
  contributingParticipantCount: number;
  hasCurrentVersion: boolean;
  force?: boolean;
}) {
  if (!args.enabled || args.paused) {
    return false;
  }

  if (!canShowCollectiveImageInPhase(args.phase)) {
    return false;
  }

  if (args.force) {
    return true;
  }

  if (args.hasCurrentVersion) {
    return args.contributingParticipantCount > 0;
  }

  return args.contributingParticipantCount >= 1;
}

function uniqueAppend(current: string[], additions: string[], limit = 10) {
  const seen = new Set(current.map((item) => item.toLowerCase()));
  const next = [...current];

  for (const addition of additions) {
    const normalized = addition.trim();

    if (normalized.length < 3 || seen.has(normalized.toLowerCase())) {
      continue;
    }

    seen.add(normalized.toLowerCase());
    next.push(normalized);
  }

  return next.slice(-limit);
}

function keywords(text: string) {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9àèéìòù]+/gi, " ")
        .split(/\s+/)
        .map((word) => word.trim())
        .filter((word) => word.length > 3 && !stopWords.has(word)),
    ),
  ).slice(0, 8);
}

export function reduceVisualState(args: {
  current: VisualState;
  contributions: Array<{ text: string }>;
  feedback: Array<{ action: CollectiveImageFeedbackAction; text: string }>;
  now: string;
}): { visualState: VisualState; visualDelta: VisualDelta } {
  const contributionText = args.contributions.map((item) => item.text).join(" ");
  const feedbackText = args.feedback.map((item) => item.text).join(" ");
  const contributionKeywords = keywords(contributionText);
  const feedbackKeywords = keywords(feedbackText);
  const removeFeedback = args.feedback.filter((item) => item.action === "REMOVE" || item.action === "LESS");
  const addFeedback = args.feedback.filter((item) => item.action === "ADD" || item.action === "MORE");
  const wrongDirection = args.feedback.filter((item) => item.action === "WRONG_DIRECTION");

  const visualDelta: VisualDelta = {
    add: [...contributionKeywords.slice(0, 5), ...addFeedback.flatMap((item) => keywords(item.text)).slice(0, 4)],
    reduce: removeFeedback.flatMap((item) => keywords(item.text)).slice(0, 6),
    emphasize: feedbackKeywords.slice(0, 6),
    avoid: wrongDirection.flatMap((item) => keywords(item.text)).slice(0, 6),
    note: wrongDirection[0]?.text ?? addFeedback[0]?.text ?? args.contributions[0]?.text ?? "Keep evolving the shared sketch.",
  };

  const thingsToAvoid = uniqueAppend(args.current.thingsToAvoid, [...visualDelta.reduce, ...visualDelta.avoid]);

  return {
    visualDelta,
    visualState: {
      ...args.current,
      coreIdea: args.current.coreIdea ?? args.contributions[0]?.text?.slice(0, 180) ?? null,
      objects: uniqueAppend(args.current.objects, contributionKeywords),
      actions: uniqueAppend(args.current.actions, visualDelta.add),
      emergingThemes: uniqueAppend(args.current.emergingThemes, [...contributionKeywords, ...feedbackKeywords], 12),
      desiredChanges: uniqueAppend(args.current.desiredChanges, visualDelta.emphasize, 12),
      thingsToAvoid,
      ambiguities: uniqueAppend(args.current.ambiguities, wrongDirection.map((item) => item.text), 8),
      lastUpdatedAt: args.now,
    },
  };
}
