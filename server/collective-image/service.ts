import "server-only";

import {
  canShowCollectiveImageInPhase,
  initialVisualState,
  reduceVisualState,
  shouldCreateCollectiveImageCheckpoint,
  shouldGenerateFirstImage,
} from "@/lib/collective-image/state";
import { createInitialCollectiveImage } from "@/server/collective-image/initial-provider";
import { collectiveImageProviderType, getCollectiveImageProvider } from "@/server/collective-image/provider";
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
  live_image_path: string | null;
  live_frame_number: number;
  live_image_updated_at: string | null;
  processed_contribution_ids?: string[];
  processed_feedback_ids?: string[];
  processed_field_submission_ids?: string[];
};

type VersionRow = {
  id: string;
  version_number: number;
  frame_number?: number | null;
  image_url: string;
  storage_path?: string | null;
  visual_state_snapshot: VisualState;
  visual_delta: VisualDelta;
  source_contribution_ids: string[];
  source_feedback_ids: string[];
  source_field_submission_ids?: string[];
  model: string;
  provider?: string | null;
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

const DEFAULT_STALE_PROCESSING_MS = 45_000;
const collectiveImageBucket = "collective-image";

function staleProcessingMs() {
  const value = Number(process.env.COLLECTIVE_IMAGE_STALE_PROCESSING_MS ?? DEFAULT_STALE_PROCESSING_MS);

  return Number.isFinite(value) && value > 0 ? value : DEFAULT_STALE_PROCESSING_MS;
}

function minUpdateIntervalMs() {
  const value = Number(process.env.COLLECTIVE_IMAGE_MIN_UPDATE_INTERVAL_MS ?? 500);
  return Number.isFinite(value) && value >= 0 ? value : 500;
}

function checkpointEveryFrames() {
  const value = Number(process.env.COLLECTIVE_IMAGE_CHECKPOINT_EVERY_FRAMES ?? 5);
  return Number.isFinite(value) && value > 0 ? value : 5;
}

function uniqueIds(ids: string[]) {
  return Array.from(new Set(ids.filter(Boolean)));
}

function extensionForContentType(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("svg")) return "svg";
  return "jpg";
}

async function signedCollectiveImageUrl(path: string | null | undefined, cacheKey?: string | number | null) {
  if (!path) {
    return null;
  }

  const supabase = createSupabaseMutationClient();
  const { data, error } = await supabase.storage.from(collectiveImageBucket).createSignedUrl(path, 60 * 60);

  if (error || !data?.signedUrl) {
    return null;
  }

  return cacheKey ? `${data.signedUrl}&v=${encodeURIComponent(String(cacheKey))}` : data.signedUrl;
}

async function imageUrlToBuffer(imageUrl: string) {
  const dataUrl = imageUrl.match(/^data:([^;]+);base64,(.+)$/);

  if (dataUrl) {
    return {
      buffer: Buffer.from(dataUrl[2], "base64"),
      contentType: dataUrl[1],
    };
  }

  const response = await fetch(imageUrl);

  if (!response.ok) {
    throw new Error(`Generated image could not be downloaded (${response.status}).`);
  }

  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") ?? "image/jpeg",
  };
}

async function storeCollectiveImageFrame(args: {
  roomId: string;
  frameNumber: number;
  imageUrl: string;
  checkpoint: boolean;
}) {
  const supabase = createSupabaseMutationClient();
  const image = await imageUrlToBuffer(args.imageUrl);
  const extension = extensionForContentType(image.contentType);
  const path = args.checkpoint
    ? `${args.roomId}/checkpoints/${String(args.frameNumber).padStart(5, "0")}-${crypto.randomUUID()}.${extension}`
    : `${args.roomId}/live.${extension}`;
  const { error } = await supabase.storage.from(collectiveImageBucket).upload(path, image.buffer, {
    upsert: !args.checkpoint,
    contentType: image.contentType,
    cacheControl: args.checkpoint ? "31536000" : "0",
  });

  if (error) {
    throw new Error("Collective Image frame could not be stored.");
  }

  return {
    path,
    imageUrl: (await signedCollectiveImageUrl(path, args.frameNumber)) ?? args.imageUrl,
  };
}

async function mapVersion(row: VersionRow): Promise<CollectiveImageVersion> {
  const signedUrl = await signedCollectiveImageUrl(row.storage_path, row.frame_number ?? row.version_number);

  return {
    id: row.id,
    versionNumber: row.version_number,
    frameNumber: row.frame_number ?? null,
    imageUrl: signedUrl ?? row.image_url,
    storagePath: row.storage_path ?? null,
    visualStateSnapshot: row.visual_state_snapshot,
    visualDelta: row.visual_delta,
    sourceContributionIds: row.source_contribution_ids ?? [],
    sourceFeedbackIds: row.source_feedback_ids ?? [],
    sourceFieldSubmissionIds: row.source_field_submission_ids ?? [],
    model: row.model,
    provider: row.provider ?? (row.model === "local-placeholder" ? "local-placeholder" : "openai"),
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
    live_image_path: null,
    live_frame_number: 0,
    live_image_updated_at: null,
    processed_contribution_ids: [],
    processed_feedback_ids: [],
    processed_field_submission_ids: [],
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
  const versions = await Promise.all(((versionsResult.data ?? []) as VersionRow[]).map(mapVersion));
  const currentVersion = versions.find((version) => version.id === settings.current_version_id) ?? versions[0] ?? null;
  const liveImageUrl = await signedCollectiveImageUrl(settings.live_image_path, settings.live_frame_number);
  const processingStartedAt = settings.processing_started_at ? new Date(settings.processing_started_at).getTime() : null;
  const processingIsStale =
    settings.status === "processing" &&
    processingStartedAt !== null &&
    Number.isFinite(processingStartedAt) &&
    Date.now() - processingStartedAt > staleProcessingMs();
  const status = processingIsStale ? (settings.live_image_path || currentVersion ? "ready" : "error") : settings.status;

  return {
    enabled: settings.enabled,
    paused: settings.paused,
    visibleOnStage: settings.visible_on_stage,
    status,
    currentVersionId: settings.current_version_id,
    currentVersion,
    liveImageUrl,
    liveFrameNumber: settings.live_frame_number ?? 0,
    liveImageUpdatedAt: settings.live_image_updated_at,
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
  const staleBefore = new Date(now.getTime() - staleProcessingMs()).toISOString();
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
      .eq("room_id", roomId)
      .then((result) => (result.error ? { data: [] } : result)),
    supabase.from("collective_image_versions").select("*").eq("room_id", roomId).order("version_number", { ascending: false }),
  ]);

  const versions = await Promise.all(((versionsResult.data ?? []) as VersionRow[]).map(mapVersion));
  const pendingContributions = ((contributionsResult.data ?? []) as ContributionInput[]).filter((contribution) => contribution.phase === phase);
  const pendingFeedback = (feedbackResult.data ?? []) as FeedbackInput[];
  const pendingFields = (fieldResult.data ?? []) as FieldInput[];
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

export async function maybeProcessCollectiveImage(args: {
  roomId: string;
  phase: JamPhase;
  force?: boolean;
  ignoreInterval?: boolean;
  seedPrompt?: string;
}) {
  if (!canShowCollectiveImageInPhase(args.phase)) {
    return { status: "skipped" as const, reason: "phase" };
  }

  const settings = await ensureCollectiveImageSettings(args.roomId);

  if (!settings.enabled || settings.paused) {
    return { status: "skipped" as const, reason: "disabled" };
  }

  if (!args.force && !args.ignoreInterval && settings.last_generation_at) {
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
    const pendingContributionIds = inputs.pendingContributions
      .map((item) => item.id)
      .filter((id) => !(lock.processed_contribution_ids ?? []).includes(id));
    const pendingFeedbackIds = inputs.pendingFeedback
      .map((item) => item.id)
      .filter((id) => !(lock.processed_feedback_ids ?? []).includes(id));
    const pendingFieldIds = inputs.pendingFields
      .map((item) => item.id)
      .filter((id) => !(lock.processed_field_submission_ids ?? []).includes(id));
    const pendingContributions = inputs.pendingContributions.filter((item) => pendingContributionIds.includes(item.id));
    const pendingFeedback = inputs.pendingFeedback.filter((item) => pendingFeedbackIds.includes(item.id));
    const pendingFields = inputs.pendingFields.filter((item) => pendingFieldIds.includes(item.id));
    const hasCurrentImage = Boolean(lock.current_version_id || lock.live_image_path);
    const firstImageReady = shouldGenerateFirstImage({
      enabled: lock.enabled,
      paused: lock.paused,
      phase: args.phase,
      activeParticipantCount: inputs.activeParticipantCount,
      contributingParticipantCount: inputs.contributingParticipantCount,
      hasCurrentVersion: hasCurrentImage,
      force: args.force,
    });
    const canSeedFirstImageFromChallenge = !hasCurrentImage && Boolean(args.seedPrompt?.trim());
    const shouldGenerate =
      firstImageReady ||
      canSeedFirstImageFromChallenge ||
      (hasCurrentImage && (pendingContributionIds.length > 0 || pendingFeedbackIds.length > 0 || pendingFieldIds.length > 0));

    const seedContributions =
      pendingContributions.length === 0 && args.seedPrompt && (!hasCurrentImage || args.force)
        ? [
            {
              id: "prompt",
              participant_id: "organizer",
              phase: args.phase,
              text: args.seedPrompt,
            } satisfies ContributionInput,
          ]
        : pendingContributions;

    const fieldContributions = pendingFields.map((field) => ({
      id: field.id,
      participant_id: "field_inject",
      phase: args.phase,
      text: field.creative_principle?.principle ?? field.explanation,
    }));
    const visualInputs = [...seedContributions, ...fieldContributions];

    if (!shouldGenerate || (visualInputs.length === 0 && pendingFeedback.length === 0)) {
      await supabase
        .from("collective_image_settings")
        .update({
          status: lock.current_version_id || lock.live_image_path ? "ready" : "waiting",
          processing_started_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("room_id", args.roomId);
      return { status: "skipped" as const, reason: "threshold" };
    }

    if (!args.force && minUpdateIntervalMs() > 0) {
      await new Promise((resolve) => setTimeout(resolve, minUpdateIntervalMs()));
    }

    const semanticStarted = Date.now();
    const now = new Date().toISOString();
    const { visualState, visualDelta } = reduceVisualState({
      current: lock.visual_state ?? initialVisualState,
      contributions: visualInputs,
      feedback: pendingFeedback,
      now,
    });
    const semanticLatencyMs = Date.now() - semanticStarted;
    const currentVersion = inputs.versions.find((version) => version.id === lock.current_version_id) ?? inputs.versions[0] ?? null;
    const nextVersionNumber = (inputs.versions[0]?.versionNumber ?? 0) + 1;
    const nextFrameNumber = (lock.live_frame_number ?? 0) + 1;
    const checkpoint = shouldCreateCollectiveImageCheckpoint(nextFrameNumber, checkpointEveryFrames(), Boolean(args.force));
    const liveImageUrl = await signedCollectiveImageUrl(lock.live_image_path, lock.live_frame_number);
    const previousImageUrl = liveImageUrl ?? currentVersion?.imageUrl ?? null;
    const generationKind = previousImageUrl ? "evolve" : "initial";

    await supabase.from("collective_image_generation_logs").insert({
      room_id: args.roomId,
      version_number: nextFrameNumber,
      generation_kind: generationKind,
      provider: previousImageUrl ? collectiveImageProviderType() : "openai",
      model: previousImageUrl
        ? process.env.COLLECTIVE_IMAGE_MODEL ?? "fal-ai/fast-lcm-diffusion/image-to-image"
        : process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1",
      status: "started",
      semantic_latency_ms: semanticLatencyMs,
      represented_contribution_count: pendingContributions.length,
      represented_feedback_count: pendingFeedback.length,
    });

    const provider = getCollectiveImageProvider();
    const generated = previousImageUrl
      ? await provider.evolveImage({ visualState, visualDelta, previousImageUrl })
      : await createInitialCollectiveImage({ visualState, visualDelta });
    const storedLive = await storeCollectiveImageFrame({
      roomId: args.roomId,
      frameNumber: nextFrameNumber,
      imageUrl: generated.imageUrl,
      checkpoint: false,
    });
    let versionId = lock.current_version_id;

    if (checkpoint) {
      const storedCheckpoint = await storeCollectiveImageFrame({
        roomId: args.roomId,
        frameNumber: nextFrameNumber,
        imageUrl: generated.imageUrl,
        checkpoint: true,
      });
      const { data: version, error: versionError } = await supabase
        .from("collective_image_versions")
        .insert({
          room_id: args.roomId,
          version_number: nextVersionNumber,
          frame_number: nextFrameNumber,
          image_url: storedCheckpoint.imageUrl,
          storage_path: storedCheckpoint.path,
          visual_state_snapshot: visualState,
          visual_delta: visualDelta,
          source_contribution_ids: pendingContributions.map((item) => item.id),
          source_feedback_ids: pendingFeedback.map((item) => item.id),
          source_field_submission_ids: pendingFields.map((item) => item.id),
          model: generated.model,
          generation_kind: generated.generationKind,
          latency_ms: generated.latencyMs,
        })
        .select("id")
        .single();

      if (versionError || !version) {
        throw new Error("Collective Image checkpoint could not be stored.");
      }

      versionId = version.id;
    }

    await Promise.all([
      supabase
        .from("collective_image_settings")
        .update({
          status: "ready",
          current_version_id: versionId,
          live_image_path: storedLive.path,
          live_frame_number: nextFrameNumber,
          live_image_updated_at: now,
          visual_state: visualState,
          last_generation_at: now,
          processing_started_at: null,
          processed_contribution_ids: uniqueIds([...(lock.processed_contribution_ids ?? []), ...pendingContributionIds]),
          processed_feedback_ids: uniqueIds([...(lock.processed_feedback_ids ?? []), ...pendingFeedbackIds]),
          processed_field_submission_ids: uniqueIds([...(lock.processed_field_submission_ids ?? []), ...pendingFieldIds]),
          updated_at: now,
        })
        .eq("room_id", args.roomId),
      pendingFeedback.length
        ? supabase
            .from("collective_image_feedback")
            .update({ processed_at: now })
            .in(
              "id",
              pendingFeedback.map((item) => item.id),
            )
        : Promise.resolve(),
      supabase.from("collective_image_generation_logs").insert({
        room_id: args.roomId,
        version_number: nextFrameNumber,
        generation_kind: generated.generationKind,
        provider: generated.provider,
        model: generated.model,
        status: "succeeded",
        latency_ms: generated.latencyMs,
        semantic_latency_ms: semanticLatencyMs,
        provider_latency_ms: generated.latencyMs,
        total_latency_ms: Date.now() - started,
        represented_contribution_count: pendingContributions.length,
        represented_feedback_count: pendingFeedback.length,
        completed_at: new Date().toISOString(),
      }),
    ]);

    void maybeProcessCollectiveImage({
      roomId: args.roomId,
      phase: args.phase,
      ignoreInterval: true,
      seedPrompt: args.seedPrompt,
    }).catch(console.error);

    return { status: "processed" as const, versionId };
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
        generation_kind: lock.live_image_path || lock.current_version_id ? "evolve" : "initial",
        provider: collectiveImageProviderType(),
        model: process.env.COLLECTIVE_IMAGE_MODEL ?? "fal-ai/fast-lcm-diffusion/image-to-image",
        status: "failed",
        latency_ms: Date.now() - started,
        total_latency_ms: Date.now() - started,
        error: message,
        completed_at: new Date().toISOString(),
      }),
    ]);
    return { status: "error" as const, error: message };
  }
}
