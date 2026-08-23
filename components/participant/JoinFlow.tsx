"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { broadcastJamChanged, joinJam } from "@/lib/jam/client-api";
import { normalizeRoomCode } from "@/lib/jam/room-code";

export function JoinFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCode = useMemo(() => normalizeRoomCode(searchParams.get("code") ?? ""), [searchParams]);
  const [roomCode, setRoomCode] = useState(initialCode);
  const [nickname, setNickname] = useState("");
  const [step, setStep] = useState<"code" | "nickname">(initialCode.length >= 4 ? "nickname" : "code");
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function continueToNickname(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (normalizeRoomCode(roomCode).length !== 4) {
      setError("Enter the four-character room code.");
      return;
    }

    setStep("nickname");
  }

  async function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsJoining(true);
    setError(null);

    try {
      const snapshot = await joinJam({
        roomCode,
        nickname,
      });
      await broadcastJamChanged(snapshot.room.code);
      router.push(`/jam/${snapshot.room.code}/play`);
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "You could not join this Jam yet.");
      setIsJoining(false);
    }
  }

  if (step === "code") {
    return (
      <form onSubmit={continueToNickname} className="grid min-h-screen content-between gap-8 px-6 py-8">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Estro Jam</p>
        <div className="grid gap-5">
          <label className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]" htmlFor="room-code">
            Enter code
          </label>
          <input
            id="room-code"
            autoFocus
            inputMode="text"
            autoCapitalize="characters"
            value={roomCode}
            onChange={(event) => setRoomCode(normalizeRoomCode(event.target.value).slice(0, 4))}
            className="h-24 w-full border-0 border-b border-[var(--line)] bg-transparent text-center font-mono text-6xl uppercase tracking-[0.18em] outline-none focus:border-[var(--accent)]"
            placeholder="K7M4"
          />
          {error ? <p className="text-center font-mono text-sm text-[var(--warning)]">{error}</p> : null}
        </div>
        <button className="min-h-16 bg-[var(--paper)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--night)]">
          Continue
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleJoin} className="grid min-h-screen content-between gap-8 px-6 py-8">
      <button
        type="button"
        onClick={() => setStep("code")}
        className="w-fit font-mono text-xs uppercase tracking-[0.2em] text-[var(--muted)]"
      >
        {normalizeRoomCode(roomCode)}
      </button>
      <div className="grid gap-5">
        <label className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]" htmlFor="nickname">
          Nickname
        </label>
        <input
          id="nickname"
          autoFocus
          maxLength={40}
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          className="h-20 w-full border-0 border-b border-[var(--line)] bg-transparent text-center text-4xl font-semibold outline-none placeholder:text-[color:rgba(244,240,232,0.28)] focus:border-[var(--accent)]"
          placeholder="Maya"
          required
        />
        {error ? <p className="text-center font-mono text-sm text-[var(--warning)]">{error}</p> : null}
      </div>
      <button
        disabled={isJoining}
        className="min-h-16 bg-[var(--paper)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--night)] disabled:cursor-wait disabled:opacity-60"
      >
        {isJoining ? "Joining" : "Join"}
      </button>
    </form>
  );
}
