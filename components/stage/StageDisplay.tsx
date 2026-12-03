"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { ConnectionStatus } from "@/components/jam/ConnectionStatus";
import { JamTimer } from "@/components/jam/JamTimer";
import { RoomQrCode } from "@/components/jam/RoomQrCode";
import { useBrowserOrigin } from "@/components/jam/useBrowserOrigin";
import { useJamRoom } from "@/components/jam/useJamRoom";
import { ErrorBlock } from "@/components/ui/ErrorBlock";
import { LoadingBlock } from "@/components/ui/LoadingBlock";
import { canShowCollectiveImageInPhase } from "@/lib/collective-image/state";
import type { JamSnapshot } from "@/types/jam";

function CrossfadeCollectiveImage({ src, frameNumber }: { src: string; frameNumber: number }) {
  const [current, setCurrent] = useState(src);
  const [previous, setPrevious] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (src === current) {
      return;
    }

    const swap = window.setTimeout(() => {
      setPrevious(current);
      setCurrent(src);
      setVisible(false);
    }, 0);
    const enter = window.setTimeout(() => setVisible(true), 20);
    const cleanup = window.setTimeout(() => setPrevious(null), 560);

    return () => {
      window.clearTimeout(swap);
      window.clearTimeout(enter);
      window.clearTimeout(cleanup);
    };
  }, [current, src]);

  return (
    <>
      {previous ? (
        <Image
          src={previous}
          alt=""
          width={1024}
          height={1024}
          unoptimized
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
        />
      ) : null}
      <Image
        key={`${frameNumber}-${current}`}
        src={current}
        alt="Collective Image"
        width={1024}
        height={1024}
        unoptimized
        className={[
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-500",
          visible ? "opacity-100" : "opacity-0",
        ].join(" ")}
      />
    </>
  );
}

function CollectiveImageStagePanel({ snapshot }: { snapshot: JamSnapshot }) {
  const collectiveImage = snapshot.collectiveImage;
  const canShow =
    collectiveImage.enabled &&
    collectiveImage.visibleOnStage &&
    canShowCollectiveImageInPhase(snapshot.room.phase);

  if (!canShow) {
    return null;
  }

  const liveImageUrl = collectiveImage.liveImageUrl ?? collectiveImage.currentVersion?.imageUrl ?? null;

  return (
    <aside className="grid content-center gap-4 text-left">
      <div className="relative aspect-square overflow-hidden border border-[var(--line)] bg-[color:rgba(244,240,232,0.06)]">
        {liveImageUrl ? (
          <CrossfadeCollectiveImage src={liveImageUrl} frameNumber={collectiveImage.liveFrameNumber} />
        ) : (
          <div className="grid h-full place-items-center px-8 text-center">
            <p className="font-mono text-sm uppercase tracking-[0.24em] text-[var(--muted)]">Taking shape...</p>
          </div>
        )}
      </div>
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
        {collectiveImage.status === "processing"
          ? "Evolving..."
          : liveImageUrl
            ? `Collective Image frame ${collectiveImage.liveFrameNumber}`
            : "Collective Image waiting"}
      </p>
    </aside>
  );
}

function FieldInjectGallery({ snapshot }: { snapshot: JamSnapshot }) {
  const submissions = snapshot.facilitation.fieldSubmissions.filter(
    (submission) => submission.interventionId === snapshot.facilitation.active?.id,
  );

  if (submissions.length === 0) {
    return (
      <div className="border border-dashed border-[var(--line)] p-8 text-center">
        <p className="font-mono text-sm uppercase tracking-[0.2em] text-[var(--muted)]">Waiting for field references</p>
      </div>
    );
  }

  return (
    <div className="grid max-h-[72vh] gap-4 overflow-hidden sm:grid-cols-2 lg:grid-cols-3">
      {submissions.slice(0, 9).map((submission) => (
        <article key={submission.id} className="grid gap-3 border border-[var(--line)] p-3 text-left">
          {submission.imageUrl ? (
            <Image
              src={submission.imageUrl}
              alt=""
              width={480}
              height={360}
              unoptimized
              className="aspect-[4/3] w-full object-cover"
            />
          ) : (
            <div className="aspect-[4/3] bg-[color:rgba(244,240,232,0.08)]" />
          )}
          <p className="line-clamp-3 text-lg font-semibold leading-tight">&quot;{submission.explanation}&quot;</p>
        </article>
      ))}
    </div>
  );
}

export function StageDisplay({ roomCode }: { roomCode: string }) {
  const { snapshot, participantOnlineCount, realtimeState, isRefreshing, error } = useJamRoom({
    roomCode,
    view: "stage",
  });
  const origin = useBrowserOrigin();

  if (!snapshot && !error) {
    return <LoadingBlock label="Opening stage" />;
  }

  if (!snapshot) {
    return <ErrorBlock title="Stage unavailable" message={error ?? "The stage could not open."} actionHref="/join" />;
  }

  const joinUrl = origin ? `${origin}/join?code=${snapshot.room.code}` : `/join?code=${snapshot.room.code}`;
  const participantRows = snapshot.participants.filter((participant) => participant.role === "participant");
  const isRemix = snapshot.room.phase === "remix_1" || snapshot.room.phase === "remix_2" || snapshot.room.phase === "remix_3";
  const showCollectiveImage =
    snapshot.collectiveImage.enabled &&
    snapshot.collectiveImage.visibleOnStage &&
    canShowCollectiveImageInPhase(snapshot.room.phase);

  if (snapshot.facilitation.active?.type === "bias_breaker") {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--stage-bg)] px-12 text-center text-[var(--paper)]">
        <section className="grid gap-10">
          <p className="font-mono text-sm uppercase tracking-[0.28em] text-[var(--accent)]">Bias Breaker</p>
          <h1 className="max-w-6xl text-7xl font-semibold leading-none">{snapshot.facilitation.active.selectedOption?.prompt}</h1>
          <p className="font-mono text-xl uppercase tracking-[0.22em] text-[var(--muted)]">Respond from your phone</p>
        </section>
      </main>
    );
  }

  if (snapshot.facilitation.active?.type === "field_inject") {
    return (
      <main className="min-h-screen bg-[var(--stage-bg)] px-12 py-10 text-[var(--paper)]">
        <section className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-7xl content-between gap-8">
          <div className="grid gap-5 text-center">
            <p className="font-mono text-sm uppercase tracking-[0.28em] text-[var(--accent)]">Field Inject</p>
            <h1 className="mx-auto max-w-6xl text-6xl font-semibold leading-none">{snapshot.facilitation.active.selectedOption?.prompt}</h1>
            <p className="font-mono text-lg uppercase tracking-[0.2em] text-[var(--muted)]">
              {snapshot.facilitation.fieldSubmissions.filter((submission) => submission.interventionId === snapshot.facilitation.active?.id).length} references
            </p>
          </div>
          <FieldInjectGallery snapshot={snapshot} />
        </section>
      </main>
    );
  }

  if (snapshot.room.phase === "ended") {
    return <main className="grid min-h-screen place-items-center bg-[var(--stage-bg)] px-12 text-center text-[var(--paper)]"><section><h1 className="text-7xl font-semibold">Jam complete.</h1><p className="mt-6 text-2xl">{snapshot.counts.contributions} contributions. Discuss the results together.</p></section></main>;
  }

  if (snapshot.room.phase === "lobby") {
    return (
      <main className="min-h-screen bg-[var(--stage-bg)] text-[var(--paper)]">
        <section className="mx-auto grid min-h-screen max-w-7xl grid-cols-[1fr_22rem] gap-12 px-12 py-10">
          <div className="grid content-between">
            <header className="flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-[0.26em] text-[var(--muted)]">Estro Jam</p>
              <ConnectionStatus state={realtimeState} isRefreshing={isRefreshing} />
            </header>
            <div className="grid gap-8">
              <p className="font-mono text-sm uppercase tracking-[0.26em] text-[var(--accent)]">Join the room</p>
              <h1 className="max-w-5xl text-7xl font-semibold leading-none">{snapshot.room.challenge}</h1>
            </div>
            <div className="grid grid-cols-2 gap-6 border-t border-[var(--line)] pt-6">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Room code</p>
                <p className="mt-2 font-mono text-7xl font-semibold tracking-[0.16em] text-[var(--accent)]">
                  {snapshot.room.code}
                </p>
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Joined</p>
                <p className="mt-2 text-7xl font-semibold">{participantRows.length}</p>
              </div>
            </div>
          </div>

          <aside className="grid content-between gap-5">
            <div className="bg-[var(--paper)] p-4">
              <RoomQrCode value={joinUrl} />
            </div>
            <div className="grid gap-3">
              <p className="break-all font-mono text-xs uppercase tracking-[0.16em] text-[var(--muted)]">{joinUrl}</p>
              <div className="flex flex-wrap gap-2">
                {participantRows.slice(0, 18).map((participant) => (
                  <span key={participant.id} className="border border-[var(--line)] px-3 py-2 text-sm">
                    {participant.nickname}
                  </span>
                ))}
              </div>
            </div>
          </aside>
        </section>
      </main>
    );
  }

  if (snapshot.room.phase === "solo") {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--stage-bg)] px-12 text-center text-[var(--paper)]">
        <section className="grid gap-10">
          <p className="font-mono text-sm uppercase tracking-[0.28em] text-[var(--accent)]">Go wide</p>
          <h1 className="max-w-6xl text-7xl font-semibold leading-none">{snapshot.room.challenge}</h1>
          <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} large />
          <p className="font-mono text-xl uppercase tracking-[0.22em] text-[var(--muted)]">
            {snapshot.counts.currentPhaseContributions} ideas in the room · {participantOnlineCount || participantRows.length} active
          </p>
        </section>
      </main>
    );
  }

  if (isRemix) {
    return (
      <main className="min-h-screen bg-[var(--stage-bg)] px-12 py-10 text-[var(--paper)]">
        <section
          className={
            showCollectiveImage
              ? "mx-auto grid min-h-[calc(100vh-5rem)] max-w-7xl items-center gap-12 lg:grid-cols-[1fr_30rem]"
              : "grid min-h-[calc(100vh-5rem)] place-items-center text-center"
          }
        >
          <div className="grid gap-10">
            <p className="font-mono text-sm uppercase tracking-[0.28em] text-[var(--accent)]">Remix</p>
            <h1 className="max-w-5xl text-7xl font-semibold leading-none">Take something. Move it somewhere new.</h1>
            <p className="font-mono text-xl uppercase tracking-[0.22em] text-[var(--muted)]">
              {snapshot.counts.currentPhaseContributions} contributions
            </p>
          </div>
          <CollectiveImageStagePanel snapshot={snapshot} />
        </section>
      </main>
    );
  }

  if (showCollectiveImage) {
    return (
      <main className="min-h-screen bg-[var(--stage-bg)] px-12 py-10 text-[var(--paper)]">
        <section className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-7xl items-center gap-12 lg:grid-cols-[1fr_30rem]">
          <div className="grid gap-8">
            <p className="font-mono text-sm uppercase tracking-[0.28em] text-[var(--accent)]">Collective Image</p>
            <h1 className="max-w-5xl text-7xl font-semibold leading-none">
              {snapshot.room.phase === "result" ? "The room wants to take these forward." : "Look up. The image is still becoming."}
            </h1>
            <p className="font-mono text-xl uppercase tracking-[0.22em] text-[var(--muted)]">
              {snapshot.counts.currentPhaseContributions} contributions
            </p>
          </div>
          <CollectiveImageStagePanel snapshot={snapshot} />
        </section>
      </main>
    );
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--stage-bg)] px-12 text-center text-[var(--paper)]">
      <section className="grid gap-8">
        <p className="font-mono text-sm uppercase tracking-[0.28em] text-[var(--accent)]">Estro Jam</p>
        <h1 className="text-7xl font-semibold">Next phase coming soon.</h1>
      </section>
    </main>
  );
}
