"use server";

import { getRedirect, type Go } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { answerToday } from "@/lib/quiz";

export async function answerQuiz(fd: FormData) {
  const redirect: Go = await getRedirect();
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/?next=/quiz/");
  if (!isRegistered(fan)) redirect("/predict/me/?welcome=1&next=%2Fquiz%2F");
  const res = answerToday(fan, Number(fd.get("choice")));
  if ("error" in res) redirect(`/quiz/?error=${encodeURIComponent(res.error)}`);
  redirect(`/quiz/?done=1#today`);
}
