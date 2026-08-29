"use client";

import { createClient, ensureAnonymousSession } from "@/lib/supabase/client";
import type { CollectiveImageFeedbackAction, DurationMode, JamSnapshot, JamView } from "@/types/jam";

type ApiResult<T> = {
  snapshot?: T;
  error?: {
    code: string;
    message: string;
  };
};

async function authedFetch<T>(path: string, init?: RequestInit) {
  const { accessToken } = await ensureAnonymousSession();
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${accessToken}`,
      ...init?.headers,
    },
  });
  const payload = (await response.json()) as ApiResult<T>;

  if (!response.ok) {
    throw new Error(payload.error?.message ?? "The Jam could not complete that action.");
  }

  if (!payload.snapshot) {
    throw new Error("The Jam response was incomplete. Try again.");
  }

  return payload.snapshot;
}

export async function createJam(input: { challenge: string; durationMode: DurationMode }) {
  return authedFetch<JamSnapshot>("/api/jam/create", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function joinJam(input: { roomCode: string; nickname: string }) {
  return authedFetch<JamSnapshot>("/api/jam/join", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function startJam(roomCode: string) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/start`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function advanceJam(roomCode: string) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/advance`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function submitSoloIdea(roomCode: string, text: string) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/contributions`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export async function submitRemix(roomCode: string, input: { text: string; parentId: string; moveId: string }) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/remix`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function setCollectiveImageSettings(
  roomCode: string,
  input: { enabled?: boolean; paused?: boolean; visibleOnStage?: boolean },
) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/collective-image/settings`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateCollectiveImageNow(roomCode: string) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/collective-image/update`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function sendCollectiveImageFeedback(
  roomCode: string,
  input: { action: CollectiveImageFeedbackAction; text: string },
) {
  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/collective-image/feedback`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchJamSnapshot(roomCode: string, view: JamView) {
  if (view === "stage" || view === "results") {
    const response = await fetch(`/api/jam/${roomCode}/snapshot?view=${view}`, {
      cache: "no-store",
    });
    const payload = (await response.json()) as ApiResult<JamSnapshot>;

    if (!response.ok || !payload.snapshot) {
      throw new Error(payload.error?.message ?? "The Jam could not refresh.");
    }

    return payload.snapshot;
  }

  return authedFetch<JamSnapshot>(`/api/jam/${roomCode}/snapshot?view=${view}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function broadcastJamChanged(roomCode: string) {
  const supabase = createClient();
  const channel = supabase.channel(`jam:${roomCode}`);

  await new Promise<void>((resolve) => {
    channel.subscribe((status: string) => {
      if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        resolve();
      }
    });
  });

  await channel.send({
    type: "broadcast",
    event: "room_changed",
    payload: {
      roomCode,
      sentAt: new Date().toISOString(),
    },
  });
  await supabase.removeChannel(channel);
}
