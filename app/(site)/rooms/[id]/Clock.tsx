"use client";

import { useEffect, useState } from "react";
import { useTr } from "@/lib/i18n/client";
import type { Turn } from "../live";

/** How long a fan has been talking now, or (`all`) in this room altogether. It counts while they talk. */
export function Clock({ turn, all }: { turn: Turn; all?: boolean }) {
  const tr = useTr();
  const [now, setNow] = useState(() => Date.now());
  const counting = turn.since > 0 && !turn.quiet;
  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [counting]);
  const s = Math.floor((all ? turn.total : 0) + (turn.since ? Math.max(0, (turn.quiet || now) - turn.since) / 1000 : 0));
  return <bdi dir="ltr">{tr.num(Math.floor(s / 60))}:{s % 60 < 10 && tr.num(0)}{tr.num(s % 60)}</bdi>;
}
