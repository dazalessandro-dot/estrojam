import "server-only";

import { addSeconds, getPhaseDurationSeconds } from "@/lib/jam/timers";
import { canStartFromPhase } from "@/lib/jam/state-machine";
import { generateRoomCode, normalizeRoomCode } from "@/lib/jam/room-code";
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
import type { CreateJamInput, JoinJamInput } from "@/server/jam/schemas";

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

function buildSnapshot(roomRow: RoomRow, participants: ParticipantRow[], userId: string | null): JamSnapshot {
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
    counts: {
      participants: participantCount,
      hosts: hostCount,
      total: mappedParticipants.length,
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
  const currentParticipant = userId
    ? participants.find((participant) => participant.user_id === userId) ?? null
    : null;

  assertSnapshotAccess(view, room, currentParticipant, userId);

  return buildSnapshot(room, participants, userId);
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

  return getRoomSnapshot(room.code, "control", userId);
}
