import "server-only";

import { canShowCollectiveImageInPhase, initialVisualState, reduceVisualState, shouldGenerateFirstImage } from "@/lib/collective-image/state";
import { generateCollectiveImage } from "@/server/collective-image/openai";
import { createSupabaseMutationClient } from "@/server/jam/supabase";
import type {
  CollectiveImageFeedbackAction,
  CollectiveImageState,
  CollectiveImageVersion,
  JamPhase,
  VisualDelta,
  VisualState,
} from "@/types/jam";

type SettingsRow = {
  room_id: string;
  enabled: boolean;
  paused: boolean;
  visible_on_stage: boolean;
  status: CollectiveImageState["status"];
  current_version_id: string | null;
  visual_state: VisualState | null;
  last_error: string | null;
  last_generation_at: string | null;
  processing_started_at: string | null;
};

type VersionRow = {
  id: string;
  version_number: number;
  image_url: string;
  visual_state_snapshot: VisualState;
  visual_delta: VisualDelta;
  source_contribution_ids: string[];
  source_feedback_ids: string[];
  source_field_submission_ids?: string[];
  model: string;
  generation_kind: CollectiveImageVersion["generationKind"];
  created_at: string;
};

type ContributionInput = {
  id: string;
  participant_id: string;
  phase: JamPhase;
  text: string;
  created_at?: string;
};

type FeedbackInput = {
  id: string;
  action: CollectiveImageFeedbackAction;
  text: string;
  created_at?: string;
};

type FieldInput = {
  id: string;
  explanation: string;
  creative_principle?: {
    principle?: string;
    keywords?: string[];
  };
  created_at?: string;
};

const staleProcessingMs = 90_000;

function minUpdateIntervalMs() {
  const value = Number(process.env.COLLECTIVE_IMAGE_MIN_UPDATE_INTERVAL_MS ?? 10_000);
  return Number.isFinite(value) && value >= 0 ? value : 10_000;
}

function mapVersion(row: VersionRow): CollectiveImageVersion {
  return {
    id: row.id,
    versionNumber: row.version_number,
    imageUrl: row.image_url,
    visualStateSnapshot: row.visual_state_snapshot,
    visualDelta: row.visual_delta,
    sourceContributionIds: row.source_contribution_ids ?? [],
    sourceFeedbackIds: row.source_feedback_ids ?? [],
    sourceFieldSubmissionIds: row.source_field_submission_ids ?? [],
    model: row.model,
    generationKind: row.generation_kind,
    createdAt: row.created_at,
  };
}

function defaultSettings(): SettingsRow {
  return {
    room_id: "",
    enabled: false,
    paused: false,
    visible_on_stage: true,
    status: "waiting",
    current_version_id: null,
    visual_state: initialVisualState,
    last_error: null,
    last_generation_at: null,
    processing_started_at: null,
  };
}

export async function ensureCollectiveImageSettings(roomId: string) {
  const supabase = createSupabaseMutationClient();

  const { data: existing, error: existingError } = await supabase
    .from("collective_image_settings")
    .select("*")
    .eq("room_id", roomId)
    .maybeSingle();

  if (existing) {
    return existing as SettingsRow;
  }

  if (existingError) {
    return { ...defaultSettings(), room_id: roomId };
  }

  const { data, error } = await supabase
    .from("collective_image_settings")
    .insert({ room_id: roomId })
    .select("*")
    .single();

  if (error) {
    const { data: racedSettings } = await supabase
      .from("collective_image_settings")
      .select("*")
      .eq("room_id", roomId)
      .maybeSingle();

    return (racedSettings as SettingsRow | null) ?? { ...defaultSettings(), room_id: roomId };
  }

  return data as SettingsRow;
}

export async function getCollectiveImageState(roomId: string): Promise<CollectiveImageState> {
  const supabase = createSupabaseMutationClient();
  const [settingsResult, versionsResult] = await Promise.all([
    supabase.from("collective_image_settings").select("*").eq("room_id", roomId).maybeSingle(),
    supabase
      .from("collective_image_versions")
      .select("*")
      .eq("room_id", roomId)
      .order("version_number", { ascending: false }),
  ]);

  const settings = (settingsResult.data as SettingsRow | null) ?? { ...defaultSettings(), room_id: roomId };
  const versions = ((versionsResult.data ?? []) as VersionRow[]).map(mapVersion);
  const currentVersion = versions.find((version) => version.id === settings.current_version_id) ?? versions[0] ?? null;

  return {
    enabled: settings.enabled,
    paused: settings.paused,
    visibleOnStage: settings.visible_on_stage,
    status: settings.status,
    currentVersionId: settings.current_version_id,
    currentVersion,
    versions,
    visualState: settings.visual_state ?? initialVisualState,
    lastError: settings.last_error,
  };
}

export async function updateCollectiveImageSettings(
  roomId: string,
  patch: { enabled?: boolean; paused?: boolean; visibleOnStage?: boolean },
) {
  const supabase = createSupabaseMutationClient();
  await ensureCollectiveImageSettings(roomId);
  const update = {
    ...(patch.enabled === undefined ? {} : { enabled: patch.enabled }),
    ...(patch.paused === undefined ? {} : { paused: patch.paused }),
    ...(patch.visibleOnStage === undefined ? {} : { visible_on_stage: patch.visibleOnStage }),
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("collective_image_settings").update(update).eq("room_id", roomId);

  if (error) {
    throw new Error("Collective Image settings could not be saved.");
  }
}

async function tryAcquireProcessingLock(roomId: string) {
  const supabase = createSupabaseMutationClient();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - staleProcessingMs).toISOString();
  const { data, error } = await supabase
    .from("collective_image_settings")
    .update({
      status: "processing",
      processing_started_at: now.toISOString(),
      last_error: null,
      updated_at: now.toISOString(),
    })
    .eq("room_id", roomId)
    .or(`status.neq.processing,processing_started_at.lt.${staleBefore}`)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as SettingsRow;
}

async function getProcessingInputs(roomId: string, phase: JamPhase) {
  const supabase = createSupabaseMutationClient();
  const [contributionsResult, feedbackResult, fieldResult, versionsResult] = await Promise.all([
    supabase
      .from("contributions")
      .select("id, participant_id, phase, text, created_at")
      .eq("room_id", roomId)
      .in("phase", ["remix_1", "remix_2", "remix_3", "shape", "gallery", "pick", "result"]),
    supabase.from("collective_image_feedback").select("id, action, text, created_at").eq("room_id", roomId).is("processed_at", null),
    supabase
      .from("field_inject_submissions")
      .select("id, explanation, creative_principle, created_at")
      .eq("room_id", roomId),
    supabase.from("collective_image_versions").select("*").eq("room_id", roomId).order("version_number", { ascending: false }),
  ]);

  const versions = ((versionsResult.data ?? []) as VersionRow[]).map(mapVersion);
  const processedContributionIds = new Set(versions.flatMap((version) => version.sourceContributionIds));
  const processedFieldIds = new Set(versions.flatMap((version) => version.sourceFieldSubmissionIds));
  const pendingContributions = ((contributionsResult.data ?? []) as ContributionInput[]).filter(
    (contribution) => !processedContributionIds.has(contribution.id),
  );
  const pendingFeedback = (feedbackResult.data ?? []) as FeedbackInput[];
  const pendingFields = ((fieldResult.data ?? []) as FieldInput[]).filter((field) => !processedFieldIds.has(field.id));
  const activeParticipantIds = new Set(((contributionsResult.data ?? []) as ContributionInput[]).map((row) => row.participant_id));
  const contributingParticipantIds = new Set(pendingContributions.filter((row) => row.phase === phase).map((row) => row.participant_id));

  return {
    pendingContributions,
    pendingFeedback,
    pendingFields,
    versions,
    activeParticipantCount: activeParticipantIds.size,
    contributingParticipantCount: contributingParticipantIds.size,
  };
}

export async function maybeProcessCollectiveImage(args: { roomId: string; phase: JamPhase; force?: boolean; seedPrompt?: string }) {
  if (!args.force && !canShowCollectiveImageInPhase(args.phase)) {
    return { status: "skipped" as const, reason: "phase" };
  }

  const settings = await ensureCollectiveImageSettings(args.roomId);

  if (!settings.enabled || settings.paused) {
    return { status: "skipped" as const, reason: "disabled" };
  }

  if (!args.force && settings.last_generation_at) {
    const elapsed = Date.now() - new Date(settings.last_generation_at).getTime();

    if (elapsed < minUpdateIntervalMs()) {
      return { status: "skipped" as const, reason: "interval" };
    }
  }

  const lock = await tryAcquireProcessingLock(args.roomId);

  if (!lock) {
    return { status: "skipped" as const, reason: "processing" };
  }

  const supabase = createSupabaseMutationClient();
  const started = Date.now();

  try {
    const inputs = await getProcessingInputs(args.roomId, args.phase);
    const shouldGenerate = shouldGenerateFirstImage({
      enabled: lock.enabled,
      paused: lock.paused,
      phase: args.phase,
      activeParticipantCount: inputs.activeParticipantCount,
      contributingParticipantCount: inputs.contributingParticipantCount,
      hasCurrentVersion: Boolean(lock.current_version_id),
      force: args.force,
    });

    const seedContributions =
      inputs.pendingContributions.length === 0 && args.force && args.seedPrompt
        ? [
            {
              id: "prompt",
              participant_id: "organizer",
              phase: args.phase,
              text: args.seedPrompt,
            } satisfies ContributionInput,
          ]
        : inputs.pendingContributions;

    const fieldContributions = inputs.pendingFields.map((field) => ({
      id: field.id,
      participant_id: "field_inject",
      phase: args.phase,
      text: field.creative_principle?.principle ?? field.explanation,
    }));
    const visualInputs = [...seedContributions, ...fieldContributions];

    if (!shouldGenerate || (visualInputs.length === 0 && inputs.pendingFeedback.length === 0)) {
      await supabase
        .from("collective_image_settings")
        .update({ status: lock.current_version_id ? "ready" : "waiting", processing_started_at: null, updated_at: new Date().toISOString() })
        .eq("room_id", args.roomId);
      return { status: "skipped" as const, reason: "threshold" };
    }

    const now = new Date().toISOString();
    const { visualState, visualDelta } = reduceVisualState({
      current: lock.visual_state ?? initialVisualState,
      contributions: visualInputs,
      feedback: inputs.pendingFeedback,
      now,
    });
    const currentVersion = inputs.versions.find((version) => version.id === lock.current_version_id) ?? inputs.versions[0] ?? null;
    const nextVersionNumber = (inputs.versions[0]?.versionNumber ?? 0) + 1;

    await supabase.from("collective_image_generation_logs").insert({
      room_id: args.roomId,
      version_number: nextVersionNumber,
      generation_kind: currentVersion ? "edit" : "generation",
      model: process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1",
      status: "started",
      represented_contribution_count: inputs.pendingContributions.length,
      represented_feedback_count: inputs.pendingFeedback.length,
    });

    const generated = await generateCollectiveImage({
      visualState,
      visualDelta,
      previousImageUrl: currentVersion?.imageUrl ?? null,
    });
    const { data: version, error: versionError } = await supabase
      .from("collective_image_versions")
      .insert({
        room_id: args.roomId,
        version_number: nextVersionNumber,
        image_url: generated.imageUrl,
        visual_state_snapshot: visualState,
        visual_delta: visualDelta,
        source_contribution_ids: inputs.pendingContributions.map((item) => item.id),
        source_feedback_ids: inputs.pendingFeedback.map((item) => item.id),
        source_field_submission_ids: inputs.pendingFields.map((item) => item.id),
        model: generated.model,
        generation_kind: generated.generationKind,
        latency_ms: generated.latencyMs,
      })
      .select("id")
      .single();

    if (versionError || !version) {
      throw new Error("Collective Image version could not be stored.");
    }

    await Promise.all([
      supabase
        .from("collective_image_settings")
        .update({
          status: "ready",
          current_version_id: version.id,
          visual_state: visualState,
          last_generation_at: now,
          processing_started_at: null,
          updated_at: now,
        })
        .eq("room_id", args.roomId),
      inputs.pendingFeedback.length
        ? supabase
            .from("collective_image_feedback")
            .update({ processed_at: now })
            .in(
              "id",
              inputs.pendingFeedback.map((item) => item.id),
            )
        : Promise.resolve(),
      supabase.from("collective_image_generation_logs").insert({
        room_id: args.roomId,
        version_number: nextVersionNumber,
        generation_kind: generated.generationKind,
        model: generated.model,
        status: "succeeded",
        latency_ms: Date.now() - started,
        represented_contribution_count: inputs.pendingContributions.length,
        represented_feedback_count: inputs.pendingFeedback.length,
        completed_at: new Date().toISOString(),
      }),
    ]);

    return { status: "processed" as const, versionId: version.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Collective Image failed.";
    await Promise.all([
      supabase
        .from("collective_image_settings")
        .update({
          status: "error",
          last_error: "Visual temporarily unavailable",
          processing_started_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("room_id", args.roomId),
      supabase.from("collective_image_generation_logs").insert({
        room_id: args.roomId,
        version_number: null,
        generation_kind: "generation",
        model: process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1",
        status: "failed",
        latency_ms: Date.now() - started,
        error: message,
        completed_at: new Date().toISOString(),
      }),
    ]);
    return { status: "error" as const, error: message };
  }
}
