"use client";

import { useEffect, useState } from "react";

import { formatTimer, getRemainingSeconds } from "@/lib/jam/timers";

export function JamTimer({ phaseEndsAt, large = false }: { phaseEndsAt: string | null; large?: boolean }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  const remaining = getRemainingSeconds(phaseEndsAt, new Date(now));

  return (
    <span className={large ? "font-mono text-8xl font-semibold leading-none" : "font-mono text-4xl font-semibold"}>
      {formatTimer(remaining)}
    </span>
  );
}
