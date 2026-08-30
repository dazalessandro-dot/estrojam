import "server-only";

import { hasExactlyFourUsableOptions, publicIntervention, selectInterventionOption } from "@/lib/facilitation/interventions";
import {
  generateBiasBreakerOptions,
  generateFieldInjectMissions,
  interpretFieldReference,
  regenerateBiasBreakerOptions,
} from "@/server/facilitation/ai";
import { JamApiError } from "@/server/jam/errors";
import { createSupabaseMutationClient } from "@/server/jam/supabase";
import type {
  FacilitationIntervention,
  FacilitationInterventionType,
  FacilitationOption,
  FacilitationState,
  FieldInjectSubmission,
  JamView,
} from "@/types/jam";

type InterventionRow = {
  id: string;
  room_id: string;
  type: FacilitationInterventionType;
  status: FacilitationIntervention["status"];
  detected_bias_label: string | null;
  detected_bias_explanation: string | null;
  evidence_summary: string | null;
  options: FacilitationOption[] | null;
  selected_option: FacilitationOption | null;
  configuration: Record<string, unknown>;
  context_snapshot: Record<string, unknown>;
  duration_seconds: number;
  created_at: string;
  launched_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
};

type ContributionInput = {
  id: string;
  text: string;
  source_type?: string;
};

type FieldSubmissionRow = {
  id: string;
  intervention_id: string;
  storage_path: string;
  explanation: string;
  creative_principle: FieldInjectSubmission["creativePrinciple"];
  created_at: string;
};

function mapIntervention(row: InterventionRow): FacilitationIntervention {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    detectedBiasLabel: row.detected_bias_label,
    detectedBiasExplanation: row.detected_bias_explanation,
    evidenceSummary: row.evidence_summary,
    options: row.options ?? [],
    selectedOption: row.selected_option,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    launchedAt: row.launched_at,
    completedAt: row.completed_at,
    cancelledAt: row.cancelled_at,
  };
}

async function mapSubmission(row: FieldSubmissionRow): Promise<FieldInjectSubmission> {
  const supabase = createSupabaseMutationClient();
  const { data } = await supabase.storage.from("field-inject").createSignedUrl(row.storage_path, 60 * 60);

  return {
    id: row.id,
    interventionId: row.intervention_id,
    imageUrl: data?.signedUrl ?? "",
    explanation: row.explanation,
    creativePrinciple: row.creative_principle ?? {},
    createdAt: row.created_at,
  };
}

export async function getFacilitationState(roomId: string, view: JamView): Promise<FacilitationState> {
  const supabase = createSupabaseMutationClient();
  const [interventionResult, submissionResult] = await Promise.all([
    supabase
      .from("facilitation_interventions")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false }),
    supabase
      .from("field_inject_submissions")
      .select("id, intervention_id, storage_path, explanation, creative_principle, created_at")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false }),
  ]);

  if (interventionResult.error) {
    return { active: null, history: [], drafts: [], fieldSubmissions: [] };
  }

  const interventions = ((interventionResult.data ?? []) as InterventionRow[]).map(mapIntervention);
  const isControl = view === "control";
  const visibleInterventions = isControl ? interventions : interventions.map(publicIntervention);
  const active = visibleInterventions.find((intervention) => intervention.status === "active") ?? null;
  const history = visibleInterventions.filter((intervention) => intervention.status !== "draft").slice(0, 12);
  const drafts = isControl ? interventions.filter((intervention) => intervention.status === "draft" || intervention.status === "ready").slice(0, 4) : [];
  const submissionRows = (submissionResult.data ?? []) as FieldSubmissionRow[];
  const fieldSubmissions = await Promise.all(submissionRows.slice(0, 30).map(mapSubmission));

  return {
    active,
    history,
    drafts,
    fieldSubmissions,
  };
}

export async function getRoomInterventions(roomId: string) {
  const supabase = createSupabaseMutationClient();
  const { data, error } = await supabase
    .from("facilitation_interventions")
    .select("*")
    .eq("room_id", roomId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new JamApiError("Facilitation tools are temporarily unavailable.", 500, "interventions_lookup_failed");
  }

  return ((data ?? []) as InterventionRow[]).map(mapIntervention);
}

export async function createOrRegenerateIntervention(args: {
  roomId: string;
  userId: string;
  type: FacilitationInterventionType;
  mode: "new" | "regenerate";
  interventionId?: string;
  challenge: string;
  contributions: ContributionInput[];
}) {
  const supabase = createSupabaseMutationClient();
  const previousInterventions = await getRoomInterventions(args.roomId);
  const contextSnapshot = {
    challenge: args.challenge,
    contributionCount: args.contributions.length,
    sampledContributionIds: args.contributions.slice(-60).map((item) => item.id),
  };

  if (args.mode === "regenerate" && args.interventionId) {
    const current = previousInterventions.find((intervention) => intervention.id === args.interventionId);

    if (!current) {
      throw new JamApiError("That intervention draft is no longer available.", 404, "intervention_not_found");
    }

    if (current.status === "active" || current.status === "completed" || current.status === "cancelled") {
      throw new JamApiError("That intervention cannot be regenerated anymore.", 409, "intervention_locked");
    }

    const options =
      current.type === "bias_breaker"
        ? await regenerateBiasBreakerOptions({ challenge: args.challenge, intervention: current })
        : await generateFieldInjectMissions({
            challenge: args.challenge,
            ideas: args.contributions,
            previousInterventions,
          });

    if (!hasExactlyFourUsableOptions(options)) {
      throw new JamApiError("Couldn't generate four useful options. Try again.", 502, "intervention_ai_invalid");
    }

    const { error } = await supabase
      .from("facilitation_interventions")
      .update({
        options,
        selected_option: null,
        status: "draft",
        context_snapshot: contextSnapshot,
      })
      .eq("id", current.id)
      .eq("room_id", args.roomId);

    if (error) {
      throw new JamApiError("The intervention options could not be saved.", 500, "intervention_update_failed");
    }

    return current.id;
  }

  const generated =
    args.type === "bias_breaker"
      ? await generateBiasBreakerOptions({
          challenge: args.challenge,
          ideas: args.contributions,
          previousInterventions,
        })
      : {
          detectedBiasLabel: null,
          detectedBiasExplanation: null,
          evidenceSummary: null,
          options: await generateFieldInjectMissions({
            challenge: args.challenge,
            ideas: args.contributions,
            previousInterventions,
          }),
        };

  if (!hasExactlyFourUsableOptions(generated.options)) {
    throw new JamApiError("Couldn't generate four useful options. Try again.", 502, "intervention_ai_invalid");
  }

  const { data, error } = await supabase
    .from("facilitation_interventions")
    .insert({
      room_id: args.roomId,
      type: args.type,
      status: "draft",
      detected_bias_label: generated.detectedBiasLabel,
      detected_bias_explanation: generated.detectedBiasExplanation,
      evidence_summary: generated.evidenceSummary,
      options: generated.options,
      selected_option: null,
      context_snapshot: contextSnapshot,
      configuration: {},
      created_by_user_id: args.userId,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new JamApiError("The intervention options could not be saved.", 500, "intervention_create_failed");
  }

  return data.id as string;
}

export async function selectFacilitationOption(args: { roomId: string; interventionId: string; optionId: string }) {
  const interventions = await getRoomInterventions(args.roomId);
  const intervention = interventions.find((item) => item.id === args.interventionId);

  if (!intervention) {
    throw new JamApiError("That intervention is no longer available.", 404, "intervention_not_found");
  }

  if (intervention.status === "active" || intervention.status === "completed" || intervention.status === "cancelled") {
    throw new JamApiError("That intervention can no longer be changed.", 409, "intervention_locked");
  }

  const selected = selectInterventionOption(intervention, args.optionId);

  if (!selected) {
    throw new JamApiError("Choose one of the four options first.", 400, "intervention_option_not_found");
  }

  const supabase = createSupabaseMutationClient();
  const { error } = await supabase
    .from("facilitation_interventions")
    .update({ selected_option: selected, status: "ready" })
    .eq("id", args.interventionId)
    .eq("room_id", args.roomId);

  if (error) {
    throw new JamApiError("That option could not be selected.", 500, "intervention_select_failed");
  }
}

export async function launchFacilitationIntervention(args: { roomId: string; interventionId: string }) {
  const interventions = await getRoomInterventions(args.roomId);
  const intervention = interventions.find((item) => item.id === args.interventionId);

  if (!intervention) {
    throw new JamApiError("That intervention is no longer available.", 404, "intervention_not_found");
  }

  if (interventions.some((item) => item.status === "active" && item.id !== intervention.id)) {
    throw new JamApiError("End the active intervention before launching another.", 409, "intervention_active_conflict");
  }

  if (intervention.status !== "ready" || !intervention.selectedOption) {
    throw new JamApiError("Select one option before launching.", 409, "intervention_not_ready");
  }

  const now = new Date().toISOString();
  const supabase = createSupabaseMutationClient();
  const { error } = await supabase
    .from("facilitation_interventions")
    .update({ status: "active", launched_at: now })
    .eq("id", args.interventionId)
    .eq("room_id", args.roomId)
    .eq("status", "ready");

  if (error) {
    throw new JamApiError("The intervention could not launch.", 500, "intervention_launch_failed");
  }
}

export async function completeFacilitationIntervention(args: { roomId: string; interventionId: string }) {
  const supabase = createSupabaseMutationClient();
  const { error } = await supabase
    .from("facilitation_interventions")
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", args.interventionId)
    .eq("room_id", args.roomId)
    .eq("status", "active");

  if (error) {
    throw new JamApiError("The intervention could not end.", 500, "intervention_complete_failed");
  }
}

export async function cancelFacilitationIntervention(args: { roomId: string; interventionId: string }) {
  const supabase = createSupabaseMutationClient();
  const { error } = await supabase
    .from("facilitation_interventions")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", args.interventionId)
    .eq("room_id", args.roomId)
    .in("status", ["draft", "ready"]);

  if (error) {
    throw new JamApiError("The intervention could not be cancelled.", 500, "intervention_cancel_failed");
  }
}

export async function assertActiveIntervention(args: {
  roomId: string;
  interventionId: string;
  type: FacilitationInterventionType;
}) {
  const interventions = await getRoomInterventions(args.roomId);
  const intervention = interventions.find(
    (item) => item.id === args.interventionId && item.type === args.type && item.status === "active",
  );

  if (!intervention?.selectedOption) {
    throw new JamApiError("That facilitation round is not active right now.", 409, "intervention_not_active");
  }

  return intervention;
}

export async function uploadFieldInjectSubmission(args: {
  roomId: string;
  interventionId: string;
  participantId: string;
  image: File;
  explanation: string;
}) {
  await assertActiveIntervention({ roomId: args.roomId, interventionId: args.interventionId, type: "field_inject" });

  if (!args.image.type.startsWith("image/")) {
    throw new JamApiError("Choose a photo for this field mission.", 400, "field_image_required");
  }

  if (args.image.size > 5 * 1024 * 1024) {
    throw new JamApiError("Choose a smaller photo under 5MB.", 400, "field_image_too_large");
  }

  const extension = args.image.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
  const storagePath = `${args.roomId}/${args.interventionId}/${args.participantId}-${crypto.randomUUID()}.${extension}`;
  const arrayBuffer = await args.image.arrayBuffer();
  const supabase = createSupabaseMutationClient();
  const upload = await supabase.storage
    .from("field-inject")
    .upload(storagePath, Buffer.from(arrayBuffer), {
      contentType: args.image.type,
      upsert: false,
    });

  if (upload.error) {
    throw new JamApiError("Your photo has not been sent yet. Try again.", 500, "field_upload_failed");
  }

  const { error } = await supabase.from("field_inject_submissions").insert({
    room_id: args.roomId,
    intervention_id: args.interventionId,
    participant_id: args.participantId,
    storage_path: storagePath,
    explanation: args.explanation,
    creative_principle: interpretFieldReference(args.explanation),
  });

  if (error) {
    throw new JamApiError("Your field note has not been saved yet. Try again.", 500, "field_submission_failed");
  }
}
