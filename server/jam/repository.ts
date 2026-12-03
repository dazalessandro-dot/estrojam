import "server-only";

import { addSeconds, getPhaseDurationSeconds } from "@/lib/jam/timers";
import { canStartFromPhase, getNextPhase, getFinishPhase } from "@/lib/jam/state-machine";
import { generateRoomCode, normalizeRoomCode } from "@/lib/jam/room-code";
import { getCreativeMove, pickCreativeMove } from "@/lib/creative-moves/moves";
import {
  ensureCollectiveImageSettings,
  getCollectiveImageState,
  maybeProcessCollectiveImage,
  updateCollectiveImageSettings,
} from "@/server/collective-image/service";
import {
  assertActiveIntervention,
  cancelFacilitationIntervention,
  completeFacilitationIntervention,
  createOrRegenerateIntervention,
  getFacilitationState,
  launchFacilitationIntervention,
  selectFacilitationOption,
  uploadFieldInjectSubmission,
} from "@/server/facilitation/service";
import { JamApiError } from "@/server/jam/errors";
import { createSupabaseMutationClient } from "@/server/jam/supabase";
import type {
  DurationMode,
  JamPhase,
  JamRoom,
  JamSnapshot,
  JamView,
  LobbyParticipant,
  ParticipantRole,
} from "@/types/jam";
import type {
  CollectiveImageFeedbackInput,
  CollectiveImageSettingsInput,
  CreateJamInput,
  CreateInterventionInput,
  InterventionActionInput,
  InterventionContributionInput,
  JoinJamInput,
  RemixContributionInput,
  SoloContributionInput,
} from "@/server/jam/schemas";

type RoomRow = {
  id: string;
  code: string;
  challenge: string;
  phase: JamPhase;
  phase_version: number;
  phase_started_at: string | null;
  phase_ends_at: string | null;
  is_paused: boolean;
  host_user_id: string;
  duration_mode: DurationMode;
  created_at: string;
  ended_at: string | null;
};

type ParticipantRow = {
  id: string;
  room_id: string;
  user_id: string;
  nickname: string;
  role: ParticipantRole;
  joined_at: string;
  last_seen_at: string | null;
};

type ContributionRow = {
  id: string;
  room_id: string;
  participant_id: string;
  phase: JamPhase;
  text: string;
  move_id: string | null;
  parent_ids: string[];
  source_type?: string;
  source_intervention_id?: string | null;
};

const remixPhases: JamPhase[] = ["remix_1", "remix_2", "remix_3"];

function mapRoom(row: RoomRow): JamRoom {
  return {
    id: row.id,
    code: row.code,
    challenge: row.challenge,
    phase: row.phase,
    phaseVersion: row.phase_version,
    phaseStartedAt: row.phase_started_at,
    phaseEndsAt: row.phase_ends_at,
    isPaused: row.is_paused,
    durationMode: row.duration_mode,
    createdAt: row.created_at,
    endedAt: row.ended_at,
  };
}

function mapParticipant(row: ParticipantRow): LobbyParticipant {
  return {
    id: row.id,
    nickname: row.nickname,
    role: row.role,
    joinedAt: row.joined_at,
    lastSeenAt: row.last_seen_at,
  };
}

async function findRoomByCode(roomCode: string) {
  const supabase = createSupabaseMutationClient();
  const code = normalizeRoomCode(roomCode);
  const { data, error } = await supabase.from("rooms").select("*").eq("code", code).maybeSingle();

  if (error) {
    throw new JamApiError("We could not load that Jam room.", 500, "room_lookup_failed");
  }

  return data as RoomRow | null;
}

async function getParticipants(roomId: string) {
  const supabase = createSupabaseMutationClient();
  const { data, error } = await supabase
    .from("participants")
    .select("*")
    .eq("room_id", roomId)
    .order("joined_at", { ascending: true });

  if (error) {
    throw new JamApiError("We could not load the people in this Jam.", 500, "participants_lookup_failed");
  }

  return (data ?? []) as ParticipantRow[];
}

async function getContributionStats(roomId: string, phase: JamPhase) {
  const supabase = createSupabaseMutationClient();
  const { data, error } = await supabase
    .from("contributions")
    .select("id, room_id, participant_id, phase, text, move_id, parent_ids")
    .eq("room_id", roomId);

  if (error) {
    throw new JamApiError("We could not count the ideas in this Jam.", 500, "contributions_count_failed");
  }

  const rows = (data ?? []) as ContributionRow[];
  const currentPhaseRows = rows.filter((row) => row.phase === phase);

  return {
    contributions: rows.length,
    currentPhaseContributions: currentPhaseRows.length,
    submittedParticipants: new Set(currentPhaseRows.map((row) => row.participant_id)).size,
  };
}

async function getRoomContributions(roomId: string) {
  const supabase = createSupabaseMutationClient();
  const { data, error } = await supabase
    .from("contributions")
    .select("id, room_id, participant_id, phase, text, move_id, parent_ids")
    .eq("room_id", roomId)
    .order("created_at", { ascending: true });

  if (error) {
    throw new JamApiError("We could not load the ideas in this Jam.", 500, "contributions_lookup_failed");
  }

  return (data ?? []) as ContributionRow[];
}

function previousContributionPhase(phase: JamPhase): JamPhase {
  if (phase === "remix_2") return "remix_1";
  if (phase === "remix_3") return "remix_2";
  return "solo";
}

function buildRemixPrompt(
  room: RoomRow,
  participant: ParticipantRow | null,
  contributions: ContributionRow[],
): JamSnapshot["remixPrompt"] {
  if (!participant || !remixPhases.includes(room.phase)) {
    return null;
  }

  const sourcePhase = previousContributionPhase(room.phase);
  const sourcePool = contributions.filter((row) => row.phase === sourcePhase);
  const otherPeopleIdeas = sourcePool.filter((row) => row.participant_id !== participant.id);
  const pool = otherPeopleIdeas.length > 0 ? otherPeopleIdeas : sourcePool;

  if (pool.length === 0) {
    return null;
  }

  const seed = `${participant.id}:${room.phase}:${room.phase_version}`;
  const sourceIndex = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % pool.length;
  const source = pool[sourceIndex];
  const roundIndex = remixPhases.indexOf(room.phase);
  const move = pickCreativeMove(seed, roundIndex);

  return {
    contributionId: source.id,
    text: source.text,
    moveId: move.id,
    moveLabel: move.label,
    moveInstruction: move.instruction,
  };
}

function buildSnapshot(
  roomRow: RoomRow,
  participants: ParticipantRow[],
  contributionStats: Awaited<ReturnType<typeof getContributionStats>>,
  userId: string | null,
  contributions: ContributionRow[],
  collectiveImage: Awaited<ReturnType<typeof getCollectiveImageState>>,
  facilitation: Awaited<ReturnType<typeof getFacilitationState>>,
): JamSnapshot {
  const currentParticipant = userId
    ? participants.find((participant) => participant.user_id === userId) ?? null
    : null;

  const mappedParticipants = participants.map(mapParticipant);
  const participantCount = mappedParticipants.filter((participant) => participant.role === "participant").length;
  const hostCount = mappedParticipants.filter((participant) => participant.role === "host").length;

  return {
    room: mapRoom(roomRow),
    participants: mappedParticipants,
    participant: currentParticipant ? mapParticipant(currentParticipant) : null,
    collectiveImage,
    facilitation,
    remixPrompt: buildRemixPrompt(roomRow, currentParticipant, contributions),
    counts: {
      participants: participantCount,
      hosts: hostCount,
      total: mappedParticipants.length,
      ...contributionStats,
    },
    serverNow: new Date().toISOString(),
  };
}

function assertSnapshotAccess(view: JamView, room: RoomRow, participant: ParticipantRow | null, userId: string | null) {
  if (view === "stage" || view === "results") {
    return;
  }

  if (!userId) {
    throw new JamApiError("Join the Jam again so we can verify this device.", 401, "missing_session");
  }

  if (view === "control") {
    const isHost = room.host_user_id === userId || participant?.role === "host";

    if (!isHost) {
      throw new JamApiError("Only the organizer can open the control surface.", 403, "host_only");
    }

    return;
  }

  if (view === "play" && participant?.role !== "participant") {
    throw new JamApiError("Join this Jam as a participant before opening the controller.", 403, "participant_only");
  }
}

export async function getRoomSnapshot(roomCode: string, view: JamView, userId: string | null) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  const participants = await getParticipants(room.id);
  const [contributionStats, collectiveImage, facilitation, contributions] = await Promise.all([
    getContributionStats(room.id, room.phase),
    getCollectiveImageState(room.id),
    getFacilitationState(room.id, view),
    view === "play" || view === "control" || view === "stage" ? getRoomContributions(room.id) : Promise.resolve([]),
  ]);
  const currentParticipant = userId
    ? participants.find((participant) => participant.user_id === userId) ?? null
    : null;

  assertSnapshotAccess(view, room, currentParticipant, userId);

  const snapshot = buildSnapshot(room, participants, contributionStats, userId, contributions, collectiveImage, facilitation);
  if (view === "control") {
    snapshot.resultContributions = contributions.map(({ id, phase, text, move_id, parent_ids }) => ({ id, phase, text, moveId: move_id, parentIds: parent_ids }));
  }
  return snapshot;
}

export async function createRoomForHost(userId: string, input: CreateJamInput) {
  const supabase = createSupabaseMutationClient();
  let lastError: unknown;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateRoomCode();
    const { data: room, error: roomError } = await supabase
      .from("rooms")
      .insert({
        code,
        challenge: input.challenge,
        duration_mode: input.durationMode,
        host_user_id: userId,
        phase: "lobby",
        phase_started_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (roomError) {
      lastError = roomError;
      if (roomError.code === "23505") {
        continue;
      }

      throw new JamApiError("We could not create the Jam room.", 500, "room_create_failed");
    }

    const { error: participantError } = await supabase.from("participants").insert({
      room_id: room.id,
      user_id: userId,
      nickname: "Host",
      role: "host",
      last_seen_at: new Date().toISOString(),
    });

    if (participantError) {
      throw new JamApiError("The Jam room was created, but organizer access could not be saved.", 500, "host_create_failed");
    }

    await ensureCollectiveImageSettings(room.id);

    return getRoomSnapshot(code, "control", userId);
  }

  console.error(lastError);
  throw new JamApiError("We could not find a free room code. Try again.", 500, "room_code_exhausted");
}

export async function joinRoomAsParticipant(userId: string, input: JoinJamInput) {
  const supabase = createSupabaseMutationClient();
  const code = normalizeRoomCode(input.roomCode);
  const room = await findRoomByCode(code);

  if (!room) {
    throw new JamApiError("That room code is not active.", 404, "room_not_found");
  }

  if (room.ended_at) {
    throw new JamApiError("That Jam has already ended.", 409, "room_ended");
  }

  const { data: existing, error: existingError } = await supabase
    .from("participants")
    .select("*")
    .eq("room_id", room.id)
    .eq("user_id", userId)
    .maybeSingle();

  if (existingError) {
    throw new JamApiError("We could not check your place in this Jam.", 500, "participant_lookup_failed");
  }

  if (existing?.role === "host") {
    throw new JamApiError("Use a separate browser or device to join your own Jam as a participant.", 409, "host_cannot_join_here");
  }

  if (existing) {
    const { error } = await supabase
      .from("participants")
      .update({
        nickname: input.nickname,
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", existing.id);

    if (error) {
      throw new JamApiError("We could not refresh your Jam nickname.", 500, "participant_update_failed");
    }
  } else {
    const { error } = await supabase.from("participants").insert({
      room_id: room.id,
      user_id: userId,
      nickname: input.nickname,
      role: "participant",
      last_seen_at: new Date().toISOString(),
    });

    if (error) {
      throw new JamApiError("We could not add you to that Jam.", 500, "participant_create_failed");
    }
  }

  return getRoomSnapshot(code, "play", userId);
}

export async function startRoom(roomCode: string, userId: string) {
  const supabase = createSupabaseMutationClient();
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can start the Jam.", 403, "host_only");
  }

  if (!canStartFromPhase(room.phase)) {
    throw new JamApiError("This Jam has already started.", 409, "already_started");
  }

  const now = new Date();
  const durationSeconds = getPhaseDurationSeconds("solo", room.duration_mode) ?? 120;
  const { error } = await supabase
    .from("rooms")
    .update({
      phase: "solo",
      phase_version: room.phase_version + 1,
      phase_started_at: now.toISOString(),
      phase_ends_at: addSeconds(now, durationSeconds).toISOString(),
      is_paused: false,
    })
    .eq("id", room.id)
    .eq("phase", "lobby");

  if (error) {
    throw new JamApiError("The Jam could not start. Try again.", 500, "start_failed");
  }

  void maybeProcessCollectiveImage({ roomId: room.id, phase: "solo", seedPrompt: room.challenge }).catch(console.error);

  return getRoomSnapshot(room.code, "control", userId);
}

export async function submitSoloContribution(roomCode: string, userId: string, input: SoloContributionInput) {
  const supabase = createSupabaseMutationClient();
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.phase !== "solo") {
    throw new JamApiError("Idea dropping is only open during GO WIDE.", 409, "wrong_phase");
  }

  const participants = await getParticipants(room.id);
  const participant = participants.find((row) => row.user_id === userId && row.role === "participant");

  if (!participant) {
    throw new JamApiError("Join this Jam as a participant before dropping ideas.", 403, "participant_only");
  }

  const { error } = await supabase.from("contributions").insert({
    room_id: room.id,
    participant_id: participant.id,
    phase: "solo",
    text: input.text,
    parent_ids: [],
  });

  if (error) {
    throw new JamApiError("Your idea has not been sent yet. Try again in a moment.", 500, "contribution_create_failed");
  }

  void maybeProcessCollectiveImage({ roomId: room.id, phase: room.phase, seedPrompt: room.challenge }).catch(console.error);

  return getRoomSnapshot(room.code, "play", userId);
}

export async function submitRemixContribution(roomCode: string, userId: string, input: RemixContributionInput) {
  const supabase = createSupabaseMutationClient();
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (!remixPhases.includes(room.phase)) {
    throw new JamApiError("Remix is not open right now.", 409, "wrong_phase");
  }

  const participants = await getParticipants(room.id);
  const participant = participants.find((row) => row.user_id === userId && row.role === "participant");

  if (!participant) {
    throw new JamApiError("Join this Jam as a participant before remixing.", 403, "participant_only");
  }

  const contributions = await getRoomContributions(room.id);
  const parent = contributions.find((row) => row.id === input.parentId);

  if (!parent || parent.room_id !== room.id) {
    throw new JamApiError("That remix source is not available anymore.", 409, "remix_source_unavailable");
  }

  const move = getCreativeMove(input.moveId);
  const { error } = await supabase.from("contributions").insert({
    room_id: room.id,
    participant_id: participant.id,
    phase: room.phase,
    text: input.text,
    move_id: move.id,
    parent_ids: [parent.id],
  });

  if (error) {
    throw new JamApiError("Your remix has not been sent yet. Try again in a moment.", 500, "remix_create_failed");
  }

  void maybeProcessCollectiveImage({ roomId: room.id, phase: room.phase, seedPrompt: room.challenge }).catch(console.error);

  return getRoomSnapshot(room.code, "play", userId);
}

export async function advanceRoom(roomCode: string, userId: string, finish = false) {
  const supabase = createSupabaseMutationClient();
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can move the Jam forward.", 403, "host_only");
  }

  const nextPhase = finish ? getFinishPhase(room.phase) : getNextPhase(room.phase);

  if (!nextPhase) {
    throw new JamApiError("This Jam is already complete.", 409, "no_next_phase");
  }

  const now = new Date();
  const durationSeconds = getPhaseDurationSeconds(nextPhase, room.duration_mode);
  const { error } = await supabase
    .from("rooms")
    .update({
      phase: nextPhase,
      phase_version: room.phase_version + 1,
      phase_started_at: now.toISOString(),
      phase_ends_at: durationSeconds ? addSeconds(now, durationSeconds).toISOString() : null,
      is_paused: false,
      ended_at: nextPhase === "ended" ? now.toISOString() : room.ended_at,
    })
    .eq("id", room.id)
    .eq("phase", room.phase);

  if (error) {
    throw new JamApiError("The Jam could not move forward. Try again.", 500, "advance_failed");
  }

  if (nextPhase !== "ended") {
    void maybeProcessCollectiveImage({ roomId: room.id, phase: nextPhase, seedPrompt: room.challenge }).catch(console.error);
  }

  return getRoomSnapshot(room.code, "control", userId);
}

export async function setCollectiveImageForRoom(roomCode: string, userId: string, input: CollectiveImageSettingsInput) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can change Collective Image.", 403, "host_only");
  }

  const previousState = await getCollectiveImageState(room.id);

  await updateCollectiveImageSettings(room.id, {
    enabled: input.enabled,
    paused: input.paused,
    visibleOnStage: input.visibleOnStage,
  });

  const isTurningOn = input.enabled === true && !previousState.enabled;
  const isResuming = input.paused === false && previousState.paused;

  if (isTurningOn || isResuming) {
    await maybeProcessCollectiveImage({
      roomId: room.id,
      phase: room.phase,
      force: isTurningOn && !previousState.currentVersion,
      seedPrompt: room.challenge,
    });
  }

  return getRoomSnapshot(room.code, "control", userId);
}

export async function updateCollectiveImageNow(roomCode: string, userId: string) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can update Collective Image.", 403, "host_only");
  }

  await maybeProcessCollectiveImage({ roomId: room.id, phase: room.phase, force: true, seedPrompt: room.challenge });

  return getRoomSnapshot(room.code, "control", userId);
}

export async function pulseCollectiveImageForRoom(roomCode: string, userId: string) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can update Collective Image.", 403, "host_only");
  }

  const result = await maybeProcessCollectiveImage({ roomId: room.id, phase: room.phase, seedPrompt: room.challenge });

  return { result };
}

export async function addCollectiveImageFeedback(roomCode: string, userId: string, input: CollectiveImageFeedbackInput) {
  const supabase = createSupabaseMutationClient();
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  const participants = await getParticipants(room.id);
  const participant = participants.find((row) => row.user_id === userId && row.role === "participant");

  if (!participant) {
    throw new JamApiError("Join this Jam as a participant before shaping the image.", 403, "participant_only");
  }

  const { error } = await supabase.from("collective_image_feedback").insert({
    room_id: room.id,
    participant_id: participant.id,
    action: input.action,
    text: input.text,
    region: input.region ?? null,
  });

  if (error) {
    throw new JamApiError("Your image feedback has not been sent yet.", 500, "collective_image_feedback_failed");
  }

  void maybeProcessCollectiveImage({ roomId: room.id, phase: room.phase, seedPrompt: room.challenge }).catch(console.error);

  return getRoomSnapshot(room.code, "play", userId);
}

export async function createFacilitationInterventionForRoom(
  roomCode: string,
  userId: string,
  input: CreateInterventionInput,
) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can use facilitation tools.", 403, "host_only");
  }

  const contributions = await getRoomContributions(room.id);
  await createOrRegenerateIntervention({
    roomId: room.id,
    userId,
    type: input.type,
    mode: input.mode,
    interventionId: input.interventionId,
    challenge: room.challenge,
    contributions,
  });

  return getRoomSnapshot(room.code, "control", userId);
}

export async function actOnFacilitationIntervention(
  roomCode: string,
  userId: string,
  interventionId: string,
  input: InterventionActionInput,
) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.host_user_id !== userId) {
    throw new JamApiError("Only the organizer can control facilitation tools.", 403, "host_only");
  }

  if (input.action === "select") {
    await selectFacilitationOption({ roomId: room.id, interventionId, optionId: input.optionId });
  }

  if (input.action === "launch") {
    await launchFacilitationIntervention({ roomId: room.id, interventionId });
  }

  if (input.action === "complete") {
    await completeFacilitationIntervention({ roomId: room.id, interventionId });
  }

  if (input.action === "cancel") {
    await cancelFacilitationIntervention({ roomId: room.id, interventionId });
  }

  return getRoomSnapshot(room.code, "control", userId);
}

export async function submitBiasBreakerContribution(
  roomCode: string,
  userId: string,
  interventionId: string,
  input: InterventionContributionInput,
) {
  const supabase = createSupabaseMutationClient();
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.phase === "ended" || room.phase === "result") {
    throw new JamApiError("This Jam has finished.", 409, "jam_finished");
  }

  const participants = await getParticipants(room.id);
  const participant = participants.find((row) => row.user_id === userId && row.role === "participant");

  if (!participant) {
    throw new JamApiError("Join this Jam as a participant before sending ideas.", 403, "participant_only");
  }

  await assertActiveIntervention({ roomId: room.id, interventionId, type: "bias_breaker" });

  const { error } = await supabase.from("contributions").insert({
    room_id: room.id,
    participant_id: participant.id,
    phase: room.phase,
    text: input.text,
    parent_ids: [],
    source_type: "bias_breaker",
    source_intervention_id: interventionId,
  });

  if (error) {
    throw new JamApiError("Your idea has not been sent yet. Try again in a moment.", 500, "intervention_contribution_failed");
  }

  void maybeProcessCollectiveImage({ roomId: room.id, phase: room.phase, seedPrompt: room.challenge }).catch(console.error);

  return getRoomSnapshot(room.code, "play", userId);
}

export async function submitFieldInjectForRoom(
  roomCode: string,
  userId: string,
  interventionId: string,
  formData: FormData,
) {
  const room = await findRoomByCode(roomCode);

  if (!room) {
    throw new JamApiError("No Jam uses that room code yet.", 404, "room_not_found");
  }

  if (room.phase === "ended" || room.phase === "result") {
    throw new JamApiError("This Jam has finished.", 409, "jam_finished");
  }

  const participants = await getParticipants(room.id);
  const participant = participants.find((row) => row.user_id === userId && row.role === "participant");

  if (!participant) {
    throw new JamApiError("Join this Jam as a participant before sending a field reference.", 403, "participant_only");
  }

  const image = formData.get("image");
  const explanation = String(formData.get("explanation") ?? "").trim();

  if (!(image instanceof File)) {
    throw new JamApiError("Choose a photo for this field mission.", 400, "field_image_required");
  }

  if (!explanation) {
    throw new JamApiError("Tell us why this reference matters.", 400, "field_explanation_required");
  }

  if (explanation.length > 800) {
    throw new JamApiError("Keep the explanation shorter.", 400, "field_explanation_too_long");
  }

  await uploadFieldInjectSubmission({
    roomId: room.id,
    interventionId,
    participantId: participant.id,
    image,
    explanation,
  });

  return getRoomSnapshot(room.code, "play", userId);
}
