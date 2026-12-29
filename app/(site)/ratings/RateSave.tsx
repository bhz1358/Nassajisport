"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { useTr } from "@/lib/i18n/client";

/** The bar that stays in sight under a long list of players: how many have a score, and the save button. */
export function RateSave({ total, label }: { total: number; label: string }) {
  const tr = useTr();
  const { pending } = useFormStatus();
  const box = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    const count = () => setN(form.querySelectorAll("input[type=radio]:checked").length);
    count();
    form.addEventListener("change", count);
    return () => form.removeEventListener("change", count);
  }, []);
  return (
    <div className="ratings-save" ref={box}>
      <span className="ratings-progress">
        <b>{tr("{0} از {1} بازیکن", tr.num(n), tr.num(total))}</b>
        <i aria-hidden="true"><i style={{ width: `${total ? (100 * n) / total : 0}%` }} /></i>
      </span>
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? tr("در حال ثبت…") : label}</button>
    </div>
  );
}
