import Link from "next/link";

import { CreateJamForm } from "@/components/organizer/CreateJamForm";

export default function JamCreatePage() {
  return (
    <main className="min-h-screen bg-[var(--paper)] text-[var(--night)]">
      <section className="mx-auto grid min-h-screen w-full max-w-5xl content-between gap-10 px-6 py-8 sm:px-10 lg:px-14">
        <nav className="flex items-center justify-between font-mono text-xs uppercase tracking-[0.18em] text-[var(--moss)]">
          <Link href="/">Estro Jam</Link>
          <Link href="/join">Join</Link>
        </nav>
        <div className="grid gap-8">
          <div className="grid gap-3">
            <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">Start a Jam</p>
            <h1 className="max-w-3xl text-5xl font-semibold leading-none sm:text-7xl">Set the room in motion.</h1>
          </div>
          <CreateJamForm />
        </div>
        <p className="max-w-xl font-mono text-xs uppercase tracking-[0.16em] text-[var(--moss)]">
          No accounts for participants. Scan, nickname, join.
        </p>
      </section>
    </main>
  );
}
