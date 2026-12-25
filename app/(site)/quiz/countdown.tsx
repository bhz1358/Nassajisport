"use client";

import { useTr } from "@/lib/i18n/client";
import { useEffect, useState } from "react";

/** Time left until midnight in Tehran (the next question). */
function left() {
  const now = new Date();
  const [h, m, s] = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Tehran", hour12: false }).split(":").map(Number);
  const sec = 86400 - (h * 3600 + m * 60 + s);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(sec / 3600))}:${p(Math.floor((sec % 3600) / 60))}:${p(sec % 60)}`;
}

export function Countdown() {
  const tr = useTr();
  const [t, setT] = useState("");
  useEffect(() => {
    setT(left());
    const id = setInterval(() => setT(left()), 1000);
    return () => clearInterval(id);
  }, []);
  return <b dir="ltr">{t ? tr.digits(t) : "…"}</b>;
}
