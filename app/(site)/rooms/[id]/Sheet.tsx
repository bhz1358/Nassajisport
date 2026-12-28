"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ToolIcon, type ToolName } from "../art";

/** A panel over the room, at the bottom of a phone's screen; Escape or a tap outside closes it. */
export function Sheet({ label, className = "", onClose, children }: { label: string; className?: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={box} className={`vsheet ${className}`} aria-label={label} onCancel={(e) => (e.preventDefault(), onClose())} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="vsheet-in">{children}</div>
    </dialog>
  );
}

/** A tool with a picture: a coloured circle and its name below. */
export function Tool({ icon, label, tone = "", badge, onClick }: { icon: ToolName | ReactNode; label: string; tone?: "" | "good" | "warn" | "bad"; badge?: string; onClick: () => void }) {
  return (
    <button type="button" className={`vtool${tone && ` is-${tone}`}`} onClick={onClick}>
      <span className="vtool-pic">{typeof icon === "string" ? <ToolIcon name={icon as ToolName} size={26} /> : icon}{badge && <b>{badge}</b>}</span>
      <span>{label}</span>
    </button>
  );
}
