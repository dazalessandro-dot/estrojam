"use client";

import { useEffect, useRef, useState } from "react";

import { JamTimer } from "@/components/jam/JamTimer";
import { useJamRoom } from "@/components/jam/useJamRoom";
import { ErrorBlock } from "@/components/ui/ErrorBlock";
import { LoadingBlock } from "@/components/ui/LoadingBlock";
import { canShowCollectiveImageInPhase } from "@/lib/collective-image/state";
import {
  broadcastJamChanged,
  sendCollectiveImageFeedback,
  submitBiasBreakerIdea,
  submitFieldInjectReference,
  submitRemix,
  submitSoloIdea,
} from "@/lib/jam/client-api";
import type { CollectiveImageFeedbackAction, FacilitationIntervention, JamPhase, JamSnapshot } from "@/types/jam";

const feedbackActions: Array<{ action: CollectiveImageFeedbackAction; label: string }> = [
  { action: "ADD", label: "Add" },
  { action: "REMOVE", label: "Remove" },
  { action: "MORE", label: "More" },
  { action: "LESS", label: "Less" },
  { action: "WRONG_DIRECTION", label: "Wrong direction" },
];

function ShapeImageFeedback({
  snapshot,
  setSnapshot,
}: {
  snapshot: JamSnapshot;
  setSnapshot: (snapshot: JamSnapshot) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [action, setAction] = useState<CollectiveImageFeedbackAction>("ADD");
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canShape =
    snapshot.collectiveImage.enabled &&
    Boolean(snapshot.collectiveImage.liveImageUrl ?? snapshot.collectiveImage.currentVersion) &&
    canShowCollectiveImageInPhase(snapshot.room.phase);

  if (!canShape) {
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const feedback = text.trim();

    if (!feedback) {
      setError("Tell us what feels wrong or missing.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setStatus(null);

    try {
      const nextSnapshot = await sendCollectiveImageFeedback(snapshot.room.code, { action, text: feedback });
      setSnapshot(nextSnapshot);
      setText("");
      setIsOpen(false);
      setStatus("Sent");
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
    } catch (feedbackError) {
      setError(feedbackError instanceof Error ? feedbackError.message : "Your image note has not been sent yet.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="grid gap-3 border-t border-[var(--line)] pt-4">
      <button
        type="button"
        onClick={() => setIsOpen((value) => !value)}
        className="min-h-12 border border-[var(--line)] px-4 font-mono text-xs uppercase tracking-[0.18em] text-[var(--paper)]"
      >
        Shape the image
      </button>
      {status ? <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--success)]">{status}</p> : null}
      {isOpen ? (
        <form onSubmit={handleSubmit} className="grid gap-3">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--muted)]">What feels wrong or missing?</p>
          <div className="flex flex-wrap gap-2">
            {feedbackActions.map((item) => (
              <button
                key={item.action}
                type="button"
                onClick={() => setAction(item.action)}
                className={[
                  "min-h-10 border px-3 font-mono text-[0.68rem] uppercase tracking-[0.12em]",
                  item.action === action ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--muted)]",
                ].join(" ")}
              >
                {item.label}
              </button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
              setStatus(null);
            }}
            rows={3}
            maxLength={280}
            placeholder="less technology"
            className="min-h-28 resize-none border border-[var(--line)] bg-transparent p-4 text-xl font-semibold leading-tight outline-none placeholder:text-[color:rgba(244,240,232,0.28)] focus:border-[var(--accent)]"
          />
          {error ? <p className="font-mono text-sm text-[var(--warning)]">{error}</p> : null}
          <button
            disabled={isSubmitting}
            className="min-h-12 bg-[var(--paper)] px-4 font-mono text-xs uppercase tracking-[0.18em] text-[var(--night)] disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting ? "Sending" : "Send note"}
          </button>
        </form>
      ) : null}
    </section>
  );
}

function SoloIdeaScreen({
  snapshot,
  setSnapshot,
}: {
  snapshot: JamSnapshot;
  setSnapshot: (snapshot: JamSnapshot) => void;
}) {
  const draftKey = `estro-jam:${snapshot.room.code}:solo-draft`;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState(() =>
    typeof window === "undefined" ? "" : (window.localStorage.getItem(draftKey) ?? ""),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.localStorage.setItem(draftKey, text);
  }, [draftKey, text]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const idea = text.trim();

    if (!idea) {
      setError("Write an idea before dropping it.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setStatus(null);

    try {
      const nextSnapshot = await submitSoloIdea(snapshot.room.code, idea);
      setSnapshot(nextSnapshot);
      setText("");
      window.localStorage.removeItem(draftKey);
      setStatus("Dropped");
      window.setTimeout(() => textareaRef.current?.focus(), 0);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Your idea has not been sent yet. It is still saved here.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen content-between bg-[var(--paper)] px-6 py-8 text-[var(--night)]">
      <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">Go wide</p>
      <form onSubmit={handleSubmit} className="grid gap-6">
        <h1 className="text-4xl font-semibold leading-tight">{snapshot.room.challenge}</h1>
        <label className="grid gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--rust)]">Write one idea</span>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setStatus(null);
              setError(null);
            }}
            rows={6}
            maxLength={1200}
            autoFocus
            placeholder="Turn waiting areas into libraries."
            className="min-h-56 resize-none border border-[color:rgba(7,10,16,0.18)] bg-transparent p-5 text-3xl font-semibold leading-tight outline-none placeholder:text-[color:rgba(7,10,16,0.28)] focus:border-[var(--accent)]"
          />
        </label>
        <div className="grid gap-3">
          {error ? <p className="font-mono text-sm text-[var(--danger)]">{error}</p> : null}
          {status ? <p className="font-mono text-sm uppercase tracking-[0.2em] text-[var(--moss)]">{status}</p> : null}
          <button
            disabled={isSubmitting}
            className="min-h-16 bg-[var(--night)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--paper)] disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting ? "Dropping" : "Drop"}
          </button>
        </div>
      </form>
      <div className="flex items-end justify-between gap-4">
        <p className="max-w-44 font-mono text-xs uppercase tracking-[0.18em] text-[var(--moss)]">
          {snapshot.counts.currentPhaseContributions} ideas in the room
        </p>
        <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} />
      </div>
    </main>
  );
}

function BiasBreakerScreen({
  snapshot,
  intervention,
  setSnapshot,
}: {
  snapshot: JamSnapshot;
  intervention: FacilitationIntervention;
  setSnapshot: (snapshot: JamSnapshot) => void;
}) {
  const draftKey = `estro-jam:${snapshot.room.code}:${intervention.id}:bias-breaker-draft`;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState(() =>
    typeof window === "undefined" ? "" : (window.localStorage.getItem(draftKey) ?? ""),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.localStorage.setItem(draftKey, text);
  }, [draftKey, text]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const idea = text.trim();

    if (!idea) {
      setError("Write one response before sending it.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setStatus(null);

    try {
      const nextSnapshot = await submitBiasBreakerIdea(snapshot.room.code, intervention.id, idea);
      setSnapshot(nextSnapshot);
      setText("");
      window.localStorage.removeItem(draftKey);
      setStatus("Sent");
      window.setTimeout(() => textareaRef.current?.focus(), 0);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your idea has not been sent yet. It is still saved here.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen content-between bg-[var(--paper)] px-6 py-8 text-[var(--night)]">
      <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">Bias Breaker</p>
      <form onSubmit={handleSubmit} className="grid gap-6">
        <h1 className="text-4xl font-semibold leading-tight">{intervention.selectedOption?.prompt}</h1>
        <label className="grid gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--rust)]">Write one response</span>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setStatus(null);
              setError(null);
            }}
            rows={6}
            maxLength={1200}
            autoFocus
            placeholder="What changes if we take that seriously?"
            className="min-h-56 resize-none border border-[color:rgba(7,10,16,0.18)] bg-transparent p-5 text-3xl font-semibold leading-tight outline-none placeholder:text-[color:rgba(7,10,16,0.28)] focus:border-[var(--accent)]"
          />
        </label>
        <div className="grid gap-3">
          {error ? <p className="font-mono text-sm text-[var(--danger)]">{error}</p> : null}
          {status ? <p className="font-mono text-sm uppercase tracking-[0.2em] text-[var(--moss)]">{status}</p> : null}
          <button
            disabled={isSubmitting}
            className="min-h-16 bg-[var(--night)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--paper)] disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting ? "Sending" : "Send"}
          </button>
        </div>
      </form>
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--moss)]">The room keeps moving after this.</p>
    </main>
  );
}

function FieldInjectScreen({
  snapshot,
  intervention,
  setSnapshot,
}: {
  snapshot: JamSnapshot;
  intervention: FacilitationIntervention;
  setSnapshot: (snapshot: JamSnapshot) => void;
}) {
  const [image, setImage] = useState<File | null>(null);
  const [explanation, setExplanation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!image) {
      setError("Choose a photo for this field mission.");
      return;
    }

    const note = explanation.trim();

    if (!note) {
      setError("Tell us why this reference matters.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setStatus(null);

    try {
      const nextSnapshot = await submitFieldInjectReference(snapshot.room.code, intervention.id, {
        image,
        explanation: note,
      });
      setSnapshot(nextSnapshot);
      setImage(null);
      setExplanation("");
      setStatus("Sent");
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your field reference has not been sent yet.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen content-between bg-[var(--night)] px-6 py-8 text-[var(--paper)]">
      <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]">Field Inject</p>
      <form onSubmit={handleSubmit} className="grid gap-5">
        <section className="grid gap-3">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--muted)]">Get out of the screen</p>
          <h1 className="text-4xl font-semibold leading-tight">{intervention.selectedOption?.prompt}</h1>
        </section>
        <label className="grid gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Take or upload photo</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              setImage(event.target.files?.[0] ?? null);
              setError(null);
              setStatus(null);
            }}
            className="min-h-14 border border-[var(--line)] p-3 font-mono text-sm"
          />
        </label>
        <label className="grid gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Why did you choose this?</span>
          <textarea
            value={explanation}
            onChange={(event) => {
              setExplanation(event.target.value);
              setError(null);
              setStatus(null);
            }}
            rows={5}
            maxLength={800}
            placeholder="People understand where to place their hand immediately."
            className="min-h-40 resize-none border border-[var(--line)] bg-transparent p-5 text-2xl font-semibold leading-tight outline-none placeholder:text-[color:rgba(244,240,232,0.28)] focus:border-[var(--accent)]"
          />
        </label>
        <div className="grid gap-3">
          {error ? <p className="font-mono text-sm text-[var(--warning)]">{error}</p> : null}
          {status ? <p className="font-mono text-sm uppercase tracking-[0.2em] text-[var(--success)]">{status}</p> : null}
          <button
            disabled={isSubmitting}
            className="min-h-16 bg-[var(--paper)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--night)] disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting ? "Sending" : "Send reference"}
          </button>
        </div>
      </form>
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
        {snapshot.facilitation.fieldSubmissions.length} references in the room
      </p>
    </main>
  );
}

function RemixScreen({
  snapshot,
  setSnapshot,
}: {
  snapshot: JamSnapshot;
  setSnapshot: (snapshot: JamSnapshot) => void;
}) {
  const remixPrompt = snapshot.remixPrompt;
  const draftKey = `estro-jam:${snapshot.room.code}:${snapshot.room.phase}:remix-draft`;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState(() =>
    typeof window === "undefined" ? "" : (window.localStorage.getItem(draftKey) ?? ""),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.localStorage.setItem(draftKey, text);
  }, [draftKey, text]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!remixPrompt) {
      setError("Waiting for ideas from the room.");
      return;
    }

    const remixText = text.trim();

    if (!remixText) {
      setError("Write a remix before dropping it.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setStatus(null);

    try {
      const nextSnapshot = await submitRemix(snapshot.room.code, {
        text: remixText,
        parentId: remixPrompt.contributionId,
        moveId: remixPrompt.moveId,
      });
      setSnapshot(nextSnapshot);
      setText("");
      window.localStorage.removeItem(draftKey);
      setStatus("Remixed");
      window.setTimeout(() => textareaRef.current?.focus(), 0);
      void broadcastJamChanged(nextSnapshot.room.code).catch(() => undefined);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Your remix has not been sent yet. It is still saved here.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!remixPrompt) {
    return (
      <main className="grid min-h-screen content-between bg-[var(--night)] px-6 py-8 text-[var(--paper)]">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]">Remix</p>
        <section className="grid gap-5">
          <h1 className="text-5xl font-semibold leading-none">Waiting for ideas.</h1>
          <p className="text-xl leading-snug text-[var(--muted)]">Look up for a moment. The room needs at least one idea to remix.</p>
        </section>
        <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} />
      </main>
    );
  }

  return (
    <main className="grid min-h-screen content-between bg-[var(--night)] px-6 py-8 text-[var(--paper)]">
      <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]">Remix</p>
      <form onSubmit={handleSubmit} className="grid gap-5">
        <div className="grid gap-3 border border-[var(--line)] p-5">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--muted)]">Someone in the room wrote</p>
          <p className="text-2xl font-semibold leading-snug">&quot;{remixPrompt.text}&quot;</p>
        </div>
        <div className="grid gap-2">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--accent)]">{remixPrompt.moveLabel}</p>
          <h1 className="text-4xl font-semibold leading-tight">{remixPrompt.moveInstruction}</h1>
        </div>
        <label className="grid gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--muted)]">Take it somewhere new</span>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setStatus(null);
              setError(null);
            }}
            rows={5}
            maxLength={1200}
            autoFocus
            placeholder="Build from this..."
            className="min-h-44 resize-none border border-[var(--line)] bg-transparent p-5 text-3xl font-semibold leading-tight outline-none placeholder:text-[color:rgba(244,240,232,0.28)] focus:border-[var(--accent)]"
          />
        </label>
        <div className="grid gap-3">
          {error ? <p className="font-mono text-sm text-[var(--warning)]">{error}</p> : null}
          {status ? <p className="font-mono text-sm uppercase tracking-[0.2em] text-[var(--success)]">{status}</p> : null}
          <button
            disabled={isSubmitting}
            className="min-h-16 bg-[var(--paper)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--night)] disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting ? "Remixing" : "Remix"}
          </button>
        </div>
      </form>
      <ShapeImageFeedback snapshot={snapshot} setSnapshot={setSnapshot} />
      <div className="flex items-end justify-between gap-4">
        <p className="max-w-44 font-mono text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
          {snapshot.counts.currentPhaseContributions} contributions
        </p>
        <JamTimer phaseEndsAt={snapshot.room.phaseEndsAt} />
      </div>
    </main>
  );
}

const remixPhases: JamPhase[] = ["remix_1", "remix_2", "remix_3"];

export function PlayController({ roomCode }: { roomCode: string }) {
  const { snapshot, error, setSnapshot } = useJamRoom({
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

  if (snapshot.room.phase === "ended" || snapshot.room.phase === "result") {
    return <main className="grid min-h-screen place-items-center bg-[var(--night)] px-6 text-center text-[var(--paper)]"><section><h1 className="text-4xl font-semibold">Jam complete.</h1><p className="mt-4 text-xl">Thank you. Look at the organizer’s screen to discuss the results.</p></section></main>;
  }

  if (snapshot.facilitation.active?.type === "bias_breaker") {
    return (
      <BiasBreakerScreen
        snapshot={snapshot}
        intervention={snapshot.facilitation.active}
        setSnapshot={setSnapshot}
      />
    );
  }

  if (snapshot.facilitation.active?.type === "field_inject") {
    return (
      <FieldInjectScreen
        snapshot={snapshot}
        intervention={snapshot.facilitation.active}
        setSnapshot={setSnapshot}
      />
    );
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
    return <SoloIdeaScreen snapshot={snapshot} setSnapshot={setSnapshot} />;
  }

  if (remixPhases.includes(snapshot.room.phase)) {
    return <RemixScreen snapshot={snapshot} setSnapshot={setSnapshot} />;
  }

  if (
    snapshot.collectiveImage.enabled &&
    (snapshot.collectiveImage.liveImageUrl ?? snapshot.collectiveImage.currentVersion) &&
    canShowCollectiveImageInPhase(snapshot.room.phase)
  ) {
    return (
      <main className="grid min-h-screen content-between bg-[var(--night)] px-6 py-8 text-[var(--paper)]">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--accent)]">Look up</p>
        <section className="grid gap-5">
          <h1 className="text-5xl font-semibold leading-none">What is the image missing?</h1>
          <p className="text-xl leading-snug text-[var(--muted)]">
            Talk with the room, then send one short correction if something feels off.
          </p>
        </section>
        <ShapeImageFeedback snapshot={snapshot} setSnapshot={setSnapshot} />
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
