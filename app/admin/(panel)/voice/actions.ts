"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { bool, num, str, withError } from "@/lib/form";
import { faNum } from "@/lib/format";
import { inviteToRoom, saveInvites, tellHostAnswer } from "@/lib/room-invites";
import { doneReport, endVoiceRoom, openRoom, setHost, setVoice } from "@/lib/voice";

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
  const back = str(fd, "from") === "fans" ? "/admin/fans/" : BACK;
  const fan = getFans().find((f) => f.id === id);
  if (on && !fan) redirect(withError(back, "یک هوادار را انتخاب کنید."));
  const asked = setHost(id, on);
  // Not waited for: a slow bot doesn't hold the panel.
  if (fan && (on || asked)) void tellHostAnswer(fan, on).catch((e) => console.error("voice answer:", (e as Error).message));
  redirect(`${back}?ok=saved`);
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

const INVITE = "/admin/voice/invite/";
/** The ticked fans, as ids that exist. */
const picked = (fd: FormData) => {
  const ids = new Set(str(fd, "fans").split(","));
  return getFans().filter((f) => ids.has(f.id)).map((f) => f.id);
};

export async function saveInviteSettings(fd: FormData) {
  await requireAccess("users");
  const auto = str(fd, "auto");
  const body = num(fd, "smsBody");
  if (body && !(Number.isInteger(body) && body > 0)) redirect(withError(INVITE, "شمارهٔ پترن فقط عدد است."));
  saveInvites({ auto: auto === "all" || auto === "off" ? auto : "list", smsBody: body || undefined });
  redirect(`${INVITE}?ok=saved`);
}

export async function saveInviteList(fd: FormData) {
  await requireAccess("users");
  const list = picked(fd);
  saveInvites({ list });
  redirect(`${INVITE}?ok=${encodeURIComponent(`لیست دعوت با ${faNum(list.length)} نفر ذخیره شد.`)}`);
}

export async function sendInvites(fd: FormData) {
  await requireAccess("users");
  const room = openRoom(str(fd, "room"));
  if (!room) redirect(withError(INVITE, "این اتاق بسته شده است."));
  const all = bool(fd, "all");
  const ids = picked(fd);
  if (!all && !ids.length) redirect(withError(INVITE, "اول هواداران را تیک بزنید یا «برای همه» را انتخاب کنید."));
  const n = inviteToRoom(room, all ? "all" : ids);
  redirect(n ? `${INVITE}?ok=${encodeURIComponent(`دعوت برای ${faNum(n)} نفر در حال ارسال است.`)}` : withError(INVITE, "کسی برای دعوت نماند: یا قبلاً به این اتاق دعوت شده‌اند یا راه ارسال ندارند."));
}
