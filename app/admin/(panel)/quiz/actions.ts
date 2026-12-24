"use server";

import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { str, withError } from "@/lib/form";
import { deleteQuestion, getQuestions, saveQuestion } from "@/lib/quiz";

const BACK = "/admin/quiz/";

export async function saveQuizQuestion(fd: FormData) {
  await requireAccess("publish");
  const id = str(fd, "id") || `a-${crypto.randomBytes(4).toString("hex")}`;
  const q = str(fd, "q").slice(0, 300);
  const options = [0, 1, 2, 3].map((i) => str(fd, `o${i}`).slice(0, 120));
  const answer = Number(str(fd, "answer"));
  const back = `${BACK}${str(fd, "id") ? `#q-${id}` : ""}`;
  if (q.length < 8) redirect(withError(back, "متن سؤال را کامل بنویسید."));
  if (options.some((o) => !o)) redirect(withError(back, "هر چهار گزینه را بنویسید."));
  if (new Set(options).size < 4) redirect(withError(back, "گزینه‌ها نباید تکراری باشند."));
  if (!(answer >= 0 && answer <= 3)) redirect(withError(back, "جواب درست را انتخاب کنید."));
  const old = getQuestions().find((x) => x.id === id);
  saveQuestion({ ...old, id, q, options, answer, note: str(fd, "note").slice(0, 400) || undefined, off: fd.get("off") === "on" || undefined });
  redirect(`${BACK}?ok=saved#q-${id}`);
}

export async function deleteQuizQuestion(fd: FormData) {
  await requireAccess("publish");
  deleteQuestion(str(fd, "id"));
  redirect(`${BACK}?ok=deleted`);
}
