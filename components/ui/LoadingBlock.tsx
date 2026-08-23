export function LoadingBlock({ label = "Loading Jam" }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[var(--night)] px-6 text-[var(--paper)]">
      <div className="grid gap-4 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--muted)]">{label}</p>
        <div className="h-1 w-56 overflow-hidden bg-[var(--line)]">
          <div className="h-full w-1/2 animate-pulse bg-[var(--accent)]" />
        </div>
      </div>
    </div>
  );
}
