"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { resetCrossword, setCrossword } from "@/lib/crossword";
import { getFans } from "@/lib/fans";
import { bool, num, str, withError } from "@/lib/form";

const BACK = "/admin/crossword/";

export async function saveCrossword(fd: FormData) {
  await requireAccess("publish");
  const minutes = num(fd, "minutes");
  if (!(minutes >= 3 && minutes <= 60)) redirect(withError(BACK, "زمان باید بین ۳ تا ۶۰ دقیقه باشد."));
  setCrossword({ minutes: Math.round(minutes), off: !bool(fd, "on") || undefined });
  redirect(`${BACK}?ok=saved`);
}

/** The list shows phones, so it needs the same access as the fans' page. */
export async function giveCrosswordAgain(fd: FormData) {
  await requireAccess("users");
  const id = str(fd, "fan");
  if (!getFans().some((f) => f.id === id)) redirect(withError(BACK, "یک هوادار را انتخاب کنید."));
  resetCrossword(id);
  redirect(`${BACK}?ok=saved`);
}
