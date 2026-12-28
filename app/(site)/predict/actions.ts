"use server";

import { getTr, getRedirect, type Go } from "@/lib/i18n/server";
import { headerUrl } from "@/lib/form";
import { currentFan, getFans, isRegistered, nameProblem, personNameProblem, saveFans, signOutFan } from "@/lib/fans";
import { savePredictions } from "@/lib/predictions";
import { removeAvatar, setAvatar } from "@/lib/fan-avatar";

const toInt = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).trim();
  return /^\d{1,2}$/.test(s) && Number(s) <= 20 ? Number(s) : undefined;
};
const back = (week: string, q: string) => `/predict/?${week ? `week=${week}&` : ""}${q}#matches`;

export async function submitPredictions(fd: FormData) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/");
  if (!isRegistered(fan)) redirect("/predict/me/?welcome=1&next=%2Fpredict%2F");
  const week = String(fd.get("week") ?? "").replace(/\D/g, "");
  const keys = fd.getAll("key").map(String);
  const entries: { key: string; home: number; away: number }[] = [];
  let half = 0;
  keys.forEach((key, i) => {
    const h = toInt(fd.get(`h${i}`));
    const a = toInt(fd.get(`a${i}`));
    if (h !== undefined && a !== undefined) entries.push({ key, home: h, away: a });
    else if (h !== undefined || a !== undefined) half++;
  });
  if (!entries.length) redirect(back(week, `error=${encodeURIComponent(half ? tr("برای هر بازی گل هر دو تیم را بنویسید.") : tr("هنوز نتیجه‌ای ننوشته‌اید."))}`));
  const saved = savePredictions(fan.id, entries);
  const note = half ? tr(" ({0} بازی که فقط گل یک تیم را داشت ذخیره نشد)", half) : "";
  redirect(back(week, saved ? `ok=${encodeURIComponent(tr("پیش‌بینی {0} بازی ثبت شد{1}. تا شروع هر بازی می‌توانید تغییرش دهید.", saved, note))}` : `error=${encodeURIComponent(tr("این بازی‌ها شروع شده‌اند و پیش‌بینی‌شان بسته است."))}`));
}

const clean = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();

/** Registration / profile: first and last name (required), display name (optional). */
export async function saveProfile(fd: FormData) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/");
  const next = String(fd.get("next") ?? "");
  const welcome = fd.get("welcome") ? "welcome=1&" : "";
  const err = (m: string) => redirect(`/predict/me/?${welcome}${next ? `next=${encodeURIComponent(next)}&` : ""}error=${encodeURIComponent(m)}`);
  const firstName = clean(fd.get("firstName"));
  const lastName = clean(fd.get("lastName"));
  const p1 = personNameProblem(firstName, "نام");
  if (p1) err(tr(p1));
  const p2 = personNameProblem(lastName, "نام خانوادگی");
  if (p2) err(tr(p2));
  // Display name: what the fan chose, else their full name (shortened to fit).
  let name = clean(fd.get("name"));
  if (!name) name = `${firstName} ${lastName}`.slice(0, 20).trim();
  const problem = nameProblem(name, fan.id);
  if (problem) err(fd.get("name") ? tr(problem) : tr("{0} (در کادر «نام نمایشی» نام دیگری بنویسید.)", tr(problem)));
  const now = new Date().toISOString();
  saveFans(getFans().map((f) => (f.id === fan.id ? { ...f, firstName, lastName, name, named: true, registeredAt: f.registeredAt ?? now } : f)));
  // Back to the page the fan signed in from (any page of this site, never another site or the panel).
  const to = /^\/(?!\/)/.test(next) && !next.includes("//") && !next.startsWith("/admin") ? headerUrl(next) : "/predict/";
  redirect(`${to}${to.includes("?") ? "&" : "?"}ok=${encodeURIComponent(isRegistered(fan) ? tr("مشخصات شما ذخیره شد.") : tr("ثبت‌نام شما کامل شد؛ خوش آمدید {0}!", firstName))}`);
}

export async function logoutFan() {
  const redirect: Go = await getRedirect();
  await signOutFan();
  redirect("/");
}

export async function uploadAvatar(fd: FormData) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/");
  const file = fd.get("photo");
  const error = file instanceof File ? await setAvatar(fan, file) : tr("عکسی انتخاب نشده است.");
  redirect(error ? `/predict/me/?error=${encodeURIComponent(error)}` : `/predict/me/?ok=${encodeURIComponent(tr("عکس پروفایل شما ذخیره شد."))}`);
}

export async function deleteAvatar() {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/");
  removeAvatar(fan.id);
  redirect(`/predict/me/?ok=${encodeURIComponent(tr("عکس پروفایل حذف شد."))}`);
}

export async function toggleRemind(fd: FormData) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/");
  const on = fd.get("remind") === "on";
  saveFans(getFans().map((f) => (f.id === fan.id ? { ...f, remind: on } : f)));
  redirect(`/predict/me/?ok=${encodeURIComponent(on ? tr("پیام‌ها و یادآوری‌ها روشن شد.") : tr("پیام‌ها و یادآوری‌ها خاموش شد."))}`);
}
