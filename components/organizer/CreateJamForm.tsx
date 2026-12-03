"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createJam } from "@/lib/jam/client-api";
import type { DurationMode } from "@/types/jam";

const durationOptions: Array<{ label: string; value: DurationMode }> = [
  { label: "5 min", value: "5_min" },
  { label: "10 min", value: "10_min" },
  { label: "15 min", value: "15_min" },
];

export function CreateJamForm() {
  const router = useRouter();
  const [challenge, setChallenge] = useState("");
  const [durationMode, setDurationMode] = useState<DurationMode>("10_min");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsCreating(true);
    setError(null);

    try {
      const snapshot = await createJam({ challenge, durationMode });
      router.push(`/jam/${snapshot.room.code}/control`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "The Jam could not be created.");
      setIsCreating(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-8">
      <div className="grid gap-4">
        <label className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--rust)]" htmlFor="challenge">
          What are we exploring?
        </label>
        <textarea
          id="challenge"
          value={challenge}
          onChange={(event) => setChallenge(event.target.value)}
          rows={5}
          maxLength={500}
          required
          placeholder="How might we make airport waiting valuable?"
          className="min-h-44 resize-none border border-[color:rgba(7,10,16,0.18)] bg-transparent p-5 text-3xl font-semibold leading-tight outline-none placeholder:text-[color:rgba(7,10,16,0.32)] focus:border-[var(--accent)] sm:text-4xl"
        />
      </div>

      <fieldset className="grid gap-3">
        <legend className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--rust)]">Target duration</legend>
        <p className="text-sm">Four timed idea rounds and one discussion block. The organizer can advance or finish early; the timers are guides, not automatic cutoffs.</p>
        <div className="grid grid-cols-3 gap-2">
          {durationOptions.map((option) => (
            <label
              key={option.value}
              className="has-[:checked]:border-[var(--night)] has-[:checked]:bg-[var(--night)] has-[:checked]:text-[var(--paper)]"
            >
              <input
                type="radio"
                name="duration"
                value={option.value}
                checked={durationMode === option.value}
                onChange={() => setDurationMode(option.value)}
                className="sr-only"
              />
              <span className="flex min-h-14 items-center justify-center border border-[color:rgba(7,10,16,0.18)] px-3 font-mono text-xs uppercase tracking-[0.18em]">
                {option.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {error ? <p className="font-mono text-sm text-[var(--danger)]">{error}</p> : null}

      <button
        type="submit"
        disabled={isCreating}
        className="min-h-16 bg-[var(--night)] px-6 font-mono text-sm uppercase tracking-[0.2em] text-[var(--paper)] disabled:cursor-wait disabled:opacity-60"
      >
        {isCreating ? "Creating" : "Create Jam"}
      </button>
    </form>
  );
}
