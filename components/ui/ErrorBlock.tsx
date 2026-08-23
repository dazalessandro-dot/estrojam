import Link from "next/link";

export function ErrorBlock({
  title = "Jam not available",
  message,
  actionHref = "/join",
  actionLabel = "Join again",
}: {
  title?: string;
  message: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--paper)] px-6 text-[var(--night)]">
      <section className="grid max-w-lg gap-6">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">{title}</p>
        <h1 className="text-4xl font-semibold leading-tight">{message}</h1>
        <Link
          href={actionHref}
          className="inline-flex min-h-12 w-fit items-center justify-center bg-[var(--night)] px-5 font-mono text-xs uppercase tracking-[0.18em] text-[var(--paper)]"
        >
          {actionLabel}
        </Link>
      </section>
    </main>
  );
}
