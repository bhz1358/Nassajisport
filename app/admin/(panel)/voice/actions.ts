"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { bool, str, withError } from "@/lib/form";
import { doneReport, endVoiceRoom, setHost, setVoice } from "@/lib/voice";

const BACK = "/admin/voice/";

export async function saveVoice(fd: FormData) {
  await requireAccess("users");
  setVoice({ off: !bool(fd, "on") || undefined, everyone: bool(fd, "everyone") || undefined });
  redirect(`${BACK}?ok=saved`);
}

export async function saveHost(fd: FormData) {
  await requireAccess("users");
  const id = str(fd, "fan");
  const on = str(fd, "to") === "on";
  if (on && !getFans().some((f) => f.id === id)) redirect(withError(BACK, "یک هوادار را انتخاب کنید."));
  setHost(id, on);
  redirect(`${BACK}?ok=saved`);
}

export async function closeRoom(fd: FormData) {
  await requireAccess("users");
  const res = await endVoiceRoom(str(fd, "room"), "admin");
  redirect(res.error ? withError(BACK, res.error) : `${BACK}?ok=saved`);
}

export async function closeReport(fd: FormData) {
  await requireAccess("users");
  doneReport(str(fd, "id"));
  redirect(`${BACK}?ok=saved`);
}
