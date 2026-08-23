import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[var(--paper)] text-[var(--night)]">
      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-between px-6 py-8 sm:px-10 lg:px-14">
        <nav className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.18em] text-[var(--moss)]">
          <span>Estro Jam</span>
          <Link href="/join">Join</Link>
        </nav>

        <div className="grid gap-8 py-16 sm:py-24">
          <p className="font-mono text-sm uppercase tracking-[0.18em] text-[var(--rust)]">
            Humans create. AI facilitates.
          </p>
          <h1 className="max-w-4xl text-6xl font-semibold leading-none sm:text-7xl lg:text-8xl">
            Estro Jam
          </h1>
          <p className="max-w-2xl font-serif text-2xl leading-snug text-[var(--moss)] sm:text-3xl">
            A real-time creative room for solo thinking, anonymous remixing, and shared direction finding.
          </p>
        </div>

        <Link
          href="/jam"
          className="inline-flex min-h-16 w-fit items-center justify-center bg-[var(--night)] px-7 font-mono text-sm uppercase tracking-[0.2em] text-[var(--paper)]"
        >
          Start a Jam
        </Link>
      </section>
    </main>
  );
}
