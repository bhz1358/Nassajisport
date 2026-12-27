"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { str, withError } from "@/lib/form";
import { giveShots, newPenaltyRound, setPenaltyOff } from "@/lib/penalty";

export async function switchPenalty(fd: FormData) {
  await requireAccess("publish");
  setPenaltyOff(fd.get("to") === "off");
  redirect("/admin/penalty/?ok=saved");
}

export async function startPenaltyRound() {
  await requireAccess("publish");
  newPenaltyRound();
  redirect("/admin/penalty/?ok=saved");
}

/** The list shows phones, so it needs the same access as the fans' page. */
export async function givePenaltyShots(fd: FormData) {
  await requireAccess("users");
  const id = str(fd, "fan");
  if (!getFans().some((f) => f.id === id)) redirect(withError("/admin/penalty/", "یک هوادار را انتخاب کنید."));
  giveShots(id);
  redirect("/admin/penalty/?ok=saved");
}
