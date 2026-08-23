"use client";

import { JamTimer } from "@/components/jam/JamTimer";
import { useJamRoom } from "@/components/jam/useJamRoom";
import { ErrorBlock } from "@/components/ui/ErrorBlock";
import { LoadingBlock } from "@/components/ui/LoadingBlock";

export function PlayController({ roomCode }: { roomCode: string }) {
  const { snapshot, error } = useJamRoom({
    roomCode,
    view: "play",
    trackCurrentParticipant: true,
  });

  if (!snapshot && !error) {
    return <LoadingBlock label="Opening controller" />;
  }

  if (!snapshot) {
    return <ErrorBlock title="Controller unavailable" message={error ?? "Join the Jam before opening the controller."} />;
  }

  if (snapshot.room.phase === "lobby") {
    return (
      <main className="grid min-h-screen content-between bg-[var(--night)] px-6 py-8 text-[var(--paper)]">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{snapshot.room.code}</p>
        <section className="grid gap-6 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]">You are in</p>
          <h1 className="text-5xl font-semibold leading-none">{snapshot.participant?.nickname}</h1>
          <p className="text-xl leading-snug text-[var(--muted)]">Look up. The organizer will start the Jam.</p>
        </section>
        <p className="text-center font-mono text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          {snapshot.counts.participants} people ready
        </p>
      </main>
    );
  }

  if (snapshot.room.phase === "solo") {
    return (
      <main className="grid min-h-screen content-between bg-[var(--paper)] px-6 py-8 text-[var(--night)]">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">Go wide</p>
        <section className="grid gap-6">
          <h1 className="text-4xl font-semibold leading-tight">{snapshot.room.challenge}</h1>
          <div className="border border-[color:rgba(7,10,16,0.18)] p-5">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--rust)]">Solo placeholder</p>
            <p className="mt-3 text-2xl font-semibold leading-snug">Idea entry starts in the next milestone.</p>
          </div>
        </section>
        <div className="flex items-end justify-between gap-4">
          <p className="max-w-44 font-mono text-xs uppercase tracking-[0.18em] text-[var(--moss)]">Stay here. Your controller recovered the current phase.</p>
          <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} />
        </div>
      </main>
    );
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--night)] px-6 text-center text-[var(--paper)]">
      <section className="grid gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]">Estro Jam</p>
        <h1 className="text-4xl font-semibold">Next phase coming soon.</h1>
      </section>
    </main>
  );
}
