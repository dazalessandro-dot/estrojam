import type { JamRoom, LobbyParticipant } from "@/types/jam";

export function isHostParticipant(participant: LobbyParticipant | null) {
  return participant?.role === "host";
}

export function canControlRoom(room: JamRoom, participant: LobbyParticipant | null) {
  return !room.endedAt && isHostParticipant(participant);
}

export function canPlayRoom(room: JamRoom, participant: LobbyParticipant | null) {
  return !room.endedAt && participant?.role === "participant";
}
