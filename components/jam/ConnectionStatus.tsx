import { cx } from "@/lib/cx";

export function ConnectionStatus({
  state,
  isRefreshing,
}: {
  state: "connecting" | "live" | "degraded";
  isRefreshing?: boolean;
}) {
  const label = state === "live" ? "Live" : state === "connecting" ? "Connecting" : "Reconnecting";

  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.18em]",
        state === "degraded" ? "text-[var(--warning)]" : "text-[var(--muted)]",
      )}
    >
      <span
        className={cx(
          "h-2 w-2 rounded-full",
          state === "live" && "bg-[var(--success)]",
          state === "connecting" && "bg-[var(--muted)]",
          state === "degraded" && "bg-[var(--warning)]",
        )}
      />
      {isRefreshing ? "Refreshing" : label}
    </span>
  );
}
