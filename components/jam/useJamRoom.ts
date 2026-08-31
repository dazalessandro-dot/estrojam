"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { canShowCollectiveImageInPhase } from "@/lib/collective-image/state";
import { fetchJamSnapshot, pulseCollectiveImage } from "@/lib/jam/client-api";
import { createClient } from "@/lib/supabase/client";
import type { JamSnapshot, JamView, PresenceMember } from "@/types/jam";

type UseJamRoomOptions = {
  roomCode: string;
  view: JamView;
  initialSnapshot?: JamSnapshot | null;
  presence?: PresenceMember;
  trackCurrentParticipant?: boolean;
};

function flattenPresence(state: Record<string, PresenceMember[]>) {
  return Object.values(state)
    .flat()
    .filter((member): member is PresenceMember => Boolean(member?.participantId && member.nickname));
}

export function useJamRoom({ roomCode, view, initialSnapshot, presence, trackCurrentParticipant }: UseJamRoomOptions) {
  const [snapshot, setSnapshot] = useState<JamSnapshot | null>(initialSnapshot ?? null);
  const [membersOnline, setMembersOnline] = useState<PresenceMember[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [realtimeState, setRealtimeState] = useState<"connecting" | "live" | "degraded">("connecting");
  const [error, setError] = useState<string | null>(null);
  const refreshInFlight = useRef(false);
  const collectiveImagePulseInFlight = useRef(false);
  const channelRef = useRef<{ track: (payload: PresenceMember) => Promise<unknown> } | null>(null);

  const refresh = useCallback(async () => {
    if (refreshInFlight.current) {
      return;
    }

    refreshInFlight.current = true;
    setIsRefreshing(true);

    try {
      const nextSnapshot = await fetchJamSnapshot(roomCode, view);
      setSnapshot(nextSnapshot);
      setError(null);
      setRealtimeState((state) => (state === "degraded" ? "degraded" : "live"));
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "The Jam could not refresh.");
      setRealtimeState("degraded");
    } finally {
      refreshInFlight.current = false;
      setIsRefreshing(false);
    }
  }, [roomCode, view]);

  useEffect(() => {
    let isMounted = true;
    const supabase = createClient();
    const channel = supabase
      .channel(`jam:${roomCode}`, {
        config: {
          presence: {
            key: presence?.participantId ?? `${view}-${roomCode}`,
          },
        },
      })
      .on("broadcast", { event: "room_changed" }, () => {
        void refresh();
      })
      .on("presence", { event: "sync" }, () => {
        if (!isMounted) {
          return;
        }

        setMembersOnline(flattenPresence(channel.presenceState() as Record<string, PresenceMember[]>));
      })
      .subscribe(async (status: string) => {
        if (!isMounted) {
          return;
        }

        if (status === "SUBSCRIBED") {
          setRealtimeState("live");
          if (presence) {
            await channel.track(presence);
          }
        }

        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setRealtimeState("degraded");
        }
      });
    channelRef.current = channel;

    const interval = window.setInterval(() => {
      void refresh();
    }, 10000);

    const initialRefresh = initialSnapshot
      ? null
      : window.setTimeout(() => {
          void refresh();
        }, 0);

    return () => {
      isMounted = false;
      window.clearInterval(interval);
      if (initialRefresh) {
        window.clearTimeout(initialRefresh);
      }
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [initialSnapshot, presence, refresh, roomCode, view]);

  useEffect(() => {
    if (!trackCurrentParticipant || !snapshot?.participant || !channelRef.current) {
      return;
    }

    void channelRef.current.track({
      participantId: snapshot.participant.id,
      nickname: snapshot.participant.nickname,
      role: snapshot.participant.role,
      onlineAt: new Date().toISOString(),
    });
  }, [snapshot?.participant, trackCurrentParticipant]);

  useEffect(() => {
    if (
      view !== "control" ||
      !snapshot?.collectiveImage.enabled ||
      snapshot.collectiveImage.paused ||
      !canShowCollectiveImageInPhase(snapshot.room.phase)
    ) {
      return;
    }

    let cancelled = false;
    const pulse = async () => {
      if (collectiveImagePulseInFlight.current || cancelled) {
        return;
      }

      collectiveImagePulseInFlight.current = true;

      try {
        await pulseCollectiveImage(roomCode);
        if (!cancelled) {
          await refresh();
        }
      } catch {
        // The normal snapshot refresh path surfaces the recoverable visual state.
      } finally {
        collectiveImagePulseInFlight.current = false;
      }
    };
    const initialPulse = window.setTimeout(() => void pulse(), 250);
    const interval = window.setInterval(() => void pulse(), 4500);

    return () => {
      cancelled = true;
      window.clearTimeout(initialPulse);
      window.clearInterval(interval);
    };
  }, [
    refresh,
    roomCode,
    snapshot?.collectiveImage.enabled,
    snapshot?.collectiveImage.paused,
    snapshot?.room.phase,
    view,
  ]);

  const participantOnlineCount = useMemo(
    () =>
      new Set(
        membersOnline
          .filter((member) => member.role === "participant")
          .map((member) => member.participantId),
      ).size,
    [membersOnline],
  );

  return {
    snapshot,
    membersOnline,
    participantOnlineCount,
    isRefreshing,
    realtimeState,
    error,
    refresh,
    setSnapshot,
  };
}
