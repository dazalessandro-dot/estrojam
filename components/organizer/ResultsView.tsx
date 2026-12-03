"use client";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { fetchJamSnapshot } from "@/lib/jam/client-api";
import { phaseLabels } from "@/lib/jam/state-machine";
import type { JamSnapshot } from "@/types/jam";

export function ResultsView({roomCode}: {roomCode: string}) {
  const [snapshot,setSnapshot] = useState<JamSnapshot|null>(null);
  const [error,setError] = useState<string|null>(null);
  const refresh = useCallback(async () => {
    try { setSnapshot(await fetchJamSnapshot(roomCode,"control")); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Results could not load."); }
  },[roomCode]);
  useEffect(() => { void refresh(); },[refresh]);
  const contributions = snapshot?.resultContributions ?? [];
  const original = contributions.filter(c=>c.parentIds.length===0);
  const remixes = contributions.filter(c=>c.parentIds.length>0);
  const byId = new Map(contributions.map(c=>[c.id,c]));
  const image = snapshot?.collectiveImage.liveImageUrl ?? snapshot?.collectiveImage.currentVersion?.imageUrl;
  const finished = snapshot?.room.phase==="ended";
  return <main className="min-h-screen bg-[var(--paper)] px-6 py-10 text-[var(--night)]">
    <section className="mx-auto grid max-w-5xl gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[var(--rust)]">Estro Jam · {roomCode}</p>
        <div className="flex gap-4"><button onClick={()=>void refresh()} className="border px-4 py-3">Refresh</button><Link href={`/jam/${roomCode}/control`} className="border px-4 py-3">Back to control</Link></div>
      </header>
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p>Loading results…</p>}
      {snapshot && <>
        <div><p className="font-mono text-sm uppercase">{finished ? "Final results" : "Live preview — the session is still open"}</p><h1 className="mt-3 text-4xl font-semibold">{snapshot.room.challenge}</h1></div>
        <div className="grid grid-cols-3 gap-4 border-y py-6">
          <div><strong className="text-3xl">{snapshot.counts.participants}</strong><p>Participants</p></div>
          <div><strong className="text-3xl">{original.length}</strong><p>Original ideas</p></div>
          <div><strong className="text-3xl">{remixes.length}</strong><p>Remixes</p></div>
        </div>
        {image && <section><h2 className="mb-3 text-2xl font-semibold">Latest Collective Image</h2><Image src={image} width={512} height={512} unoptimized alt="Latest collective image" className="max-w-full"/><p className="mt-2 text-sm">Last available frame, not a new synthesis.</p></section>}
        <section className="grid gap-3"><h2 className="text-2xl font-semibold">Original contributions</h2>{original.length===0 && <p>No ideas submitted yet.</p>}{original.map(c=><article key={c.id} className="border p-4"><p className="font-mono text-xs uppercase">{phaseLabels[c.phase]}</p><p className="mt-2 whitespace-pre-wrap text-xl">{c.text}</p></article>)}</section>
        <section className="grid gap-3"><h2 className="text-2xl font-semibold">How ideas evolved</h2>{remixes.length===0 && <p>No remixes submitted yet.</p>}{remixes.map(c=><article key={c.id} className="border p-4"><p className="font-mono text-xs uppercase">{phaseLabels[c.phase]}</p>{c.parentIds.map(id=><p key={id} className="mt-2 text-sm text-[var(--moss)]">From: {byId.get(id)?.text ?? "Earlier contribution"}</p>)}<p className="mt-2 whitespace-pre-wrap text-xl">{c.text}</p></article>)}</section>
        {!!snapshot.collectiveImage.visualState.emergingThemes.length && <section><h2 className="text-2xl font-semibold">Visual themes</h2><p className="mt-2">{snapshot.collectiveImage.visualState.emergingThemes.join(" · ")}</p></section>}
        <p className="text-sm">Only submitted contributions are shown. Names are omitted; this is a discussion aid, not an AI-generated consensus.</p>
      </>}
    </section>
  </main>;
}
