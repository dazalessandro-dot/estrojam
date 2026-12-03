"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { ConnectionStatus } from "@/components/jam/ConnectionStatus";
import { JamTimer } from "@/components/jam/JamTimer";
import { RoomQrCode } from "@/components/jam/RoomQrCode";
import { useBrowserOrigin } from "@/components/jam/useBrowserOrigin";
import { useJamRoom } from "@/components/jam/useJamRoom";
import { ErrorBlock } from "@/components/ui/ErrorBlock";
import { LoadingBlock } from "@/components/ui/LoadingBlock";
import {
  advanceJam,
  broadcastJamChanged,
  cancelFacilitationIntervention,
  completeFacilitationIntervention,
  createFacilitationIntervention,
  launchFacilitationIntervention,
  selectFacilitationInterventionOption,
  setCollectiveImageSettings,
  startJam,
  updateCollectiveImageNow,
} from "@/lib/jam/client-api";
import { phaseLabels } from "@/lib/jam/state-machine";
import { cx } from "@/lib/cx";

export function ControlSurface({ roomCode }: { roomCode: string }) {
  const { snapshot, membersOnline, realtimeState, isRefreshing, error, refresh, setSnapshot } = useJamRoom({
    roomCode,
    view: "control",
  });
  const origin = useBrowserOrigin();
  const router = useRouter();
  const [isStarting, setIsStarting] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isChangingImage, setIsChangingImage] = useState(false);
  const [isFacilitating, setIsFacilitating] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const onlineParticipantIds = useMemo(
    () => new Set(membersOnline.filter((member) => member.role === "participant").map((member) => member.participantId)),
    [membersOnline],
  );

  if (!snapshot && !error) {
    return <LoadingBlock label="Opening control" />;
  }

  if (!snapshot) {
    return <ErrorBlock title="Control unavailable" message={error ?? "The control surface could not open."} actionHref="/jam" actionLabel="Start over" />;
  }

  const activeSnapshot = snapshot;
  const participantRows = snapshot.participants.filter((participant) => participant.role === "participant");
  const joinUrl = origin ? `${origin}/join?code=${snapshot.room.code}` : `/join?code=${snapshot.room.code}`;
  const isLobby = snapshot.room.phase === "lobby";
  const isSolo = snapshot.room.phase === "solo";
  const isRemix = snapshot.room.phase === "remix_1" || snapshot.room.phase === "remix_2" || snapshot.room.phase === "remix_3";

  async function handleStart() {
    setIsStarting(true);
    setStartError(null);

    try {
      const nextSnapshot = await startJam(activeSnapshot.room.code);
      setSnapshot(nextSnapshot);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
      await refresh();
    } catch (startJamError) {
      setStartError(startJamError instanceof Error ? startJamError.message : "The Jam could not start.");
    } finally {
      setIsStarting(false);
    }
  }

  async function handleAdvance(finish = false) {
    setIsAdvancing(true);
    setStartError(null);

    try {
      const nextSnapshot = await advanceJam(activeSnapshot.room.code, finish);
      setSnapshot(nextSnapshot);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
      if (finish) {
        router.push(`/jam/${nextSnapshot.room.code}/results`);
      } else {
        await refresh();
      }
    } catch (advanceError) {
      setStartError(advanceError instanceof Error ? advanceError.message : "The Jam could not move forward.");
    } finally {
      setIsAdvancing(false);
    }
  }

  async function handleCollectiveImageSettings(input: {
    enabled?: boolean;
    paused?: boolean;
    visibleOnStage?: boolean;
  }) {
    setIsChangingImage(true);
    setStartError(null);

    try {
      const nextSnapshot = await setCollectiveImageSettings(activeSnapshot.room.code, input);
      setSnapshot(nextSnapshot);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
      await refresh();
    } catch (settingsError) {
      setStartError(settingsError instanceof Error ? settingsError.message : "Collective Image could not be changed.");
    } finally {
      setIsChangingImage(false);
    }
  }

  async function handleCollectiveImageUpdate() {
    setIsChangingImage(true);
    setStartError(null);

    try {
      const nextSnapshot = await updateCollectiveImageNow(activeSnapshot.room.code);
      setSnapshot(nextSnapshot);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
      await refresh();
    } catch (updateError) {
      setStartError(updateError instanceof Error ? updateError.message : "Collective Image could not update right now.");
    } finally {
      setIsChangingImage(false);
    }
  }

  async function handleCreateIntervention(
    type: "bias_breaker" | "field_inject",
    mode: "new" | "regenerate" = "new",
    interventionId?: string,
  ) {
    setIsFacilitating(true);
    setStartError(null);

    try {
      const nextSnapshot = await createFacilitationIntervention(activeSnapshot.room.code, { type, mode, interventionId });
      setSnapshot(nextSnapshot);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
      await refresh();
    } catch (interventionError) {
      setStartError(interventionError instanceof Error ? interventionError.message : "Facilitation tools could not respond.");
    } finally {
      setIsFacilitating(false);
    }
  }

  async function handleInterventionAction(
    interventionId: string,
    action: "select" | "launch" | "complete" | "cancel",
    optionId?: string,
  ) {
    setIsFacilitating(true);
    setStartError(null);

    try {
      const nextSnapshot =
        action === "select" && optionId
          ? await selectFacilitationInterventionOption(activeSnapshot.room.code, interventionId, optionId)
          : action === "launch"
            ? await launchFacilitationIntervention(activeSnapshot.room.code, interventionId)
            : action === "complete"
              ? await completeFacilitationIntervention(activeSnapshot.room.code, interventionId)
              : await cancelFacilitationIntervention(activeSnapshot.room.code, interventionId);
      setSnapshot(nextSnapshot);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
      await refresh();
    } catch (interventionError) {
      setStartError(interventionError instanceof Error ? interventionError.message : "That intervention could not be changed.");
    } finally {
      setIsFacilitating(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--control-bg)] text-[var(--paper)]">
      <section className="mx-auto grid min-h-screen max-w-7xl gap-6 px-6 py-6 lg:grid-cols-[1fr_24rem]">
        <div className="grid content-between gap-6">
          <header className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-5">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Estro Jam</p>
              <h1 className="mt-2 text-5xl font-semibold leading-none">{phaseLabels[snapshot.room.phase]}</h1>
            </div>
            <div className="grid justify-items-end gap-2 text-right">
              <ConnectionStatus state={realtimeState} isRefreshing={isRefreshing} />
              <p className="font-mono text-sm uppercase tracking-[0.24em] text-[var(--accent)]">{snapshot.room.code}</p>
            </div>
          </header>

          <section className="grid gap-8">
            <div className="max-w-4xl">
              <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--muted)]">Challenge</p>
              <p className="mt-3 text-4xl font-semibold leading-tight lg:text-6xl">{snapshot.room.challenge}</p>
            </div>

            {isLobby ? (
              <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
                <div className="grid gap-4">
                  <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
                    {participantRows.length} people ready
                  </p>
                  <div className="grid gap-2">
                    {participantRows.length === 0 ? (
                      <div className="border border-dashed border-[var(--line)] p-6 text-[var(--muted)]">
                        Waiting for the first participant to join.
                      </div>
                    ) : (
                      participantRows.map((participant) => (
                        <div
                          key={participant.id}
                          className="flex min-h-14 items-center justify-between border border-[var(--line)] px-4"
                        >
                          <span className="text-lg font-semibold">{participant.nickname}</span>
                          <span
                            className={cx(
                              "font-mono text-[0.68rem] uppercase tracking-[0.18em]",
                              onlineParticipantIds.has(participant.id) ? "text-[var(--success)]" : "text-[var(--muted)]",
                            )}
                          >
                            {onlineParticipantIds.has(participant.id) ? "Online" : "Away"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div className="grid gap-3">
                  <RoomQrCode value={joinUrl} />
                  <p className="break-all text-center font-mono text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                    {joinUrl}
                  </p>
                </div>
              </div>
            ) : null}

            {isSolo ? (
              <div className="grid gap-6 border border-[var(--line)] p-6">
                <div className="flex flex-wrap items-end justify-between gap-6">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--accent)]">Solo</p>
                    <p className="mt-2 max-w-2xl text-2xl text-[var(--muted)]">
                      Participants are dropping ideas from their phones.
                    </p>
                  </div>
                  <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} />
                </div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
                  {snapshot.counts.submittedParticipants} / {participantRows.length} submitted ·{" "}
                  {snapshot.counts.currentPhaseContributions} ideas
                </p>
              </div>
            ) : null}

            {isRemix ? (
              <div className="grid gap-6 border border-[var(--line)] p-6">
                <div className="flex flex-wrap items-end justify-between gap-6">
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--accent)]">Remix</p>
                    <p className="mt-2 max-w-2xl text-2xl text-[var(--muted)]">
                      Participants are transforming anonymous ideas from the room.
                    </p>
                  </div>
                  <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} />
                </div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
                  {snapshot.counts.submittedParticipants} / {participantRows.length} submitted ·{" "}
                  {snapshot.counts.currentPhaseContributions} remix contributions
                </p>
              </div>
            ) : null}
          </section>

          <footer className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-5">
            <Link
              href={`/jam/${snapshot.room.code}/stage`}
              target="_blank"
              className="inline-flex min-h-12 items-center justify-center border border-[var(--line)] px-5 font-mono text-xs uppercase tracking-[0.18em]"
            >
              Open stage
            </Link>
            <Link
              href={`/jam/${snapshot.room.code}/results`}
              className="inline-flex min-h-12 items-center justify-center border border-[var(--line)] px-5 font-mono text-xs uppercase tracking-[0.18em] text-[var(--muted)]"
            >
              {snapshot.room.phase === "ended" ? "Results" : "Preview results"}
            </Link>
          </footer>
        </div>

        <aside className="grid content-between gap-4 border border-[var(--line)] p-5">
          <div className="grid gap-6">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Room code</p>
              <p className="mt-2 font-mono text-6xl font-semibold tracking-[0.16em] text-[var(--accent)]">
                {snapshot.room.code}
              </p>
            </div>
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Submitted</p>
              <p className="mt-2 text-5xl font-semibold">{snapshot.counts.currentPhaseContributions}</p>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {snapshot.counts.submittedParticipants} people have dropped at least one idea.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Current phase</p>
              <p className="mt-2 text-3xl font-semibold">{phaseLabels[snapshot.room.phase]}</p>
            </div>
            <div className="grid gap-4 border-t border-[var(--line)] pt-5">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Facilitation Tools</p>
                {snapshot.facilitation.active ? (
                  <div className="mt-3 grid gap-3 border border-[var(--accent)] p-3">
                    <p className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-[var(--accent)]">
                      {snapshot.facilitation.active.type === "bias_breaker" ? "Bias Breaker active" : "Field Inject active"}
                    </p>
                    <p className="text-lg font-semibold leading-snug">{snapshot.facilitation.active.selectedOption?.prompt}</p>
                    <button
                      onClick={() => handleInterventionAction(snapshot.facilitation.active!.id, "complete")}
                      disabled={isFacilitating}
                      className="min-h-10 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.14em] disabled:cursor-wait disabled:text-[var(--muted)]"
                    >
                      End intervention
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[var(--muted)]">Optional prompts for when the room needs a nudge.</p>
                )}
              </div>

              <div className="grid gap-3">
                {(["bias_breaker", "field_inject"] as const).map((toolType) => {
                  const draft = snapshot.facilitation.drafts.find((item) => item.type === toolType);
                  const title = toolType === "bias_breaker" ? "Bias Breaker" : "Field Inject";
                  const action = toolType === "bias_breaker" ? "Find a bias" : "Create mission";

                  return (
                    <div key={toolType} className="grid gap-3 border border-[var(--line)] p-3">
                      <div>
                        <p className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-[var(--accent)]">{title}</p>
                        <p className="mt-1 text-sm text-[var(--muted)]">
                          {toolType === "bias_breaker"
                            ? "Challenge a hidden assumption."
                            : "Bring the outside world into the jam."}
                        </p>
                      </div>

                      {draft ? (
                        <div className="grid gap-3">
                          {draft.detectedBiasExplanation ? (
                            <div className="grid gap-1">
                              <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--muted)]">
                                We seem to be assuming
                              </p>
                              <p className="text-sm font-semibold">&quot;{draft.detectedBiasExplanation}&quot;</p>
                            </div>
                          ) : null}

                          <div className="grid gap-2">
                            {draft.options.map((option) => (
                              <button
                                key={option.id}
                                onClick={() => handleInterventionAction(draft.id, "select", option.id)}
                                disabled={isFacilitating}
                                className={cx(
                                  "min-h-12 border px-3 text-left text-sm leading-snug disabled:cursor-wait disabled:opacity-60",
                                  draft.selectedOption?.id === option.id
                                    ? "border-[var(--accent)] text-[var(--accent)]"
                                    : "border-[var(--line)] text-[var(--paper)]",
                                )}
                              >
                                {option.prompt}
                                {option.rationaleForFacilitator ? (
                                  <span className="mt-1 block text-xs text-[var(--muted)]">{option.rationaleForFacilitator}</span>
                                ) : null}
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => handleCreateIntervention(toolType, "regenerate", draft.id)}
                              disabled={isFacilitating}
                              className="min-h-10 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.12em] disabled:cursor-wait disabled:text-[var(--muted)]"
                            >
                              Regenerate 4
                            </button>
                            <button
                              onClick={() => handleCreateIntervention(toolType)}
                              disabled={isFacilitating}
                              className="min-h-10 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.12em] disabled:cursor-wait disabled:text-[var(--muted)]"
                            >
                              {toolType === "bias_breaker" ? "Find another" : "Different missions"}
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => handleInterventionAction(draft.id, "launch")}
                              disabled={isFacilitating || !draft.selectedOption || Boolean(snapshot.facilitation.active)}
                              className="min-h-10 bg-[var(--accent)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.12em] text-[var(--night)] disabled:cursor-not-allowed disabled:bg-[var(--line)] disabled:text-[var(--muted)]"
                            >
                              Launch
                            </button>
                            <button
                              onClick={() => handleInterventionAction(draft.id, "cancel")}
                              disabled={isFacilitating}
                              className="min-h-10 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.12em] disabled:cursor-wait disabled:text-[var(--muted)]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleCreateIntervention(toolType)}
                          disabled={isFacilitating}
                          className="min-h-11 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--paper)] disabled:cursor-wait disabled:text-[var(--muted)]"
                        >
                          {isFacilitating ? "Working" : action}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {snapshot.facilitation.history.length ? (
                <div className="grid gap-2">
                  <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--muted)]">Intervention history</p>
                  {snapshot.facilitation.history.slice(0, 4).map((intervention) => (
                    <div key={intervention.id} className="border border-[var(--line)] p-2">
                      <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--muted)]">
                        {intervention.type === "bias_breaker" ? "Bias Breaker" : "Field Inject"} · {intervention.status}
                      </p>
                      <p className="mt-1 text-sm leading-snug">{intervention.selectedOption?.prompt ?? intervention.options[0]?.prompt}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="grid gap-4 border-t border-[var(--line)] pt-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Collective Image</p>
                  <p className="mt-2 text-sm text-[var(--muted)]">
                    {snapshot.collectiveImage.enabled
                      ? snapshot.collectiveImage.status === "processing"
                        ? "Evolving now"
                        : snapshot.collectiveImage.status === "error"
                          ? "Visual temporarily unavailable"
                          : snapshot.collectiveImage.currentVersion
                            ? `Ready · frame ${snapshot.collectiveImage.liveFrameNumber || snapshot.collectiveImage.currentVersion.versionNumber}`
                            : "Waiting for enough remix input"
                      : "Off by default"}
                  </p>
                </div>
                <button
                  onClick={() => handleCollectiveImageSettings({ enabled: !snapshot.collectiveImage.enabled })}
                  disabled={isChangingImage}
                  className={cx(
                    "min-h-10 min-w-24 border px-3 font-mono text-[0.68rem] uppercase tracking-[0.16em] disabled:cursor-wait disabled:opacity-60",
                    snapshot.collectiveImage.enabled
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--line)] text-[var(--muted)]",
                  )}
                >
                  {snapshot.collectiveImage.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleCollectiveImageSettings({ paused: !snapshot.collectiveImage.paused })}
                  disabled={!snapshot.collectiveImage.enabled || isChangingImage}
                  className="min-h-11 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--paper)] disabled:cursor-not-allowed disabled:text-[var(--muted)]"
                >
                  {snapshot.collectiveImage.paused ? "Paused" : "Active"}
                </button>
                <button
                  onClick={() =>
                    handleCollectiveImageSettings({ visibleOnStage: !snapshot.collectiveImage.visibleOnStage })
                  }
                  disabled={!snapshot.collectiveImage.enabled || isChangingImage}
                  className="min-h-11 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--paper)] disabled:cursor-not-allowed disabled:text-[var(--muted)]"
                >
                  {snapshot.collectiveImage.visibleOnStage ? "On Stage" : "Hidden"}
                </button>
              </div>

              <button
                onClick={handleCollectiveImageUpdate}
                disabled={!snapshot.collectiveImage.enabled || isChangingImage}
                className="min-h-11 border border-[var(--line)] px-3 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--paper)] disabled:cursor-not-allowed disabled:text-[var(--muted)]"
              >
                {isChangingImage ? "Working" : "Update now"}
              </button>

              {(snapshot.collectiveImage.liveImageUrl ?? snapshot.collectiveImage.currentVersion?.imageUrl) ? (
                <a
                  href={snapshot.collectiveImage.liveImageUrl ?? snapshot.collectiveImage.currentVersion!.imageUrl}
                  target="_blank"
                  className="grid gap-2 border border-[var(--line)] p-2"
                >
                  <Image
                    src={snapshot.collectiveImage.liveImageUrl ?? snapshot.collectiveImage.currentVersion!.imageUrl}
                    alt="Collective Image preview"
                    width={512}
                    height={512}
                    unoptimized
                    className="aspect-square w-full object-cover"
                  />
                  <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--muted)]">
                    Open frame {snapshot.collectiveImage.liveFrameNumber || snapshot.collectiveImage.currentVersion?.versionNumber}
                  </span>
                </a>
              ) : null}

              {snapshot.collectiveImage.versions.length ? (
                <div className="grid gap-2">
                  <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--muted)]">History</p>
                  <div className="flex flex-wrap gap-2">
                    {[...snapshot.collectiveImage.versions].reverse().map((version) => (
                      <a
                        key={version.id}
                        href={version.imageUrl}
                        target="_blank"
                        className={cx(
                          "inline-flex min-h-9 items-center border px-3 font-mono text-[0.68rem] uppercase tracking-[0.12em]",
                          version.id === snapshot.collectiveImage.currentVersionId
                            ? "border-[var(--accent)] text-[var(--accent)]"
                            : "border-[var(--line)] text-[var(--muted)]",
                        )}
                      >
                        V{version.versionNumber}
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3">
            {startError ? <p className="font-mono text-sm text-[var(--warning)]">{startError}</p> : null}
            <button
              onClick={handleStart}
              disabled={!isLobby || isStarting}
              className="min-h-14 bg-[var(--accent)] px-5 font-mono text-xs uppercase tracking-[0.18em] text-[var(--night)] disabled:cursor-not-allowed disabled:bg-[var(--line)] disabled:text-[var(--muted)]"
            >
              {isStarting ? "Starting" : isLobby ? "Start Jam" : "Jam started"}
            </button>
            {!isLobby && snapshot.room.phase !== "ended" ? (
              <button
                onClick={() => { if (window.confirm("Finish the Jam and show all submitted ideas?")) void handleAdvance(true); }}
                disabled={isAdvancing}
                className="min-h-14 bg-[var(--accent)] px-5 font-mono text-xs uppercase tracking-[0.18em] text-[var(--night)] disabled:opacity-60"
              >Finish &amp; view results</button>
            ) : null}
            {!isLobby && snapshot.room.phase !== "remix_3" && snapshot.room.phase !== "ended" ? (
              <button
                onClick={() => handleAdvance()}
                disabled={isAdvancing || snapshot.room.phase === "ended" || snapshot.room.phase === "remix_3"}
                className="min-h-14 border border-[var(--line)] px-5 font-mono text-xs uppercase tracking-[0.18em] text-[var(--paper)] disabled:cursor-not-allowed disabled:text-[var(--muted)]"
              >
                {isAdvancing ? "Moving" : "Continue"}
              </button>
            ) : null}
          </div>
        </aside>
      </section>
    </main>
  );
}
