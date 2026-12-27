"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { newPenaltyRound, setPenaltyOff } from "@/lib/penalty";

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
