import Link from "next/link";

type PageProps = {
  params: Promise<{
    roomCode: string;
  }>;
};

export default async function ResultsPage({ params }: PageProps) {
  const { roomCode } = await params;

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--paper)] px-6 text-[var(--night)]">
      <section className="grid max-w-2xl gap-6">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">{roomCode}</p>
        <h1 className="text-5xl font-semibold leading-none">Results will appear after the playable loop is complete.</h1>
        <p className="font-serif text-2xl leading-snug text-[var(--moss)]">
          This first milestone stops at the multiplayer lobby and SOLO placeholder.
        </p>
        <Link
          href={`/jam/${roomCode}/control`}
          className="inline-flex min-h-12 w-fit items-center justify-center bg-[var(--night)] px-5 font-mono text-xs uppercase tracking-[0.18em] text-[var(--paper)]"
        >
          Back to control
        </Link>
      </section>
    </main>
  );
}
