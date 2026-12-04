"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { file, num, str, withError } from "@/lib/form";
import { getLeague } from "@/lib/league";
import { forgetReport, getReports, reportId, saveReports, type MatchReport, type SheetPlayer } from "@/lib/match-reports";
import { fixtureKey } from "@/lib/predict-score";
import { MAX_UPLOAD_BYTES, saveUploadAsWebp } from "@/lib/media";
import { getCommentary, saveCommentary, type CommentaryLine } from "@/lib/match-commentary";
import { draftFromSheet, draftTarget, saveDraft } from "@/lib/sheet-import";
import { ocrAvailable, readSheet } from "@/lib/sheet-ocr";
import { rereadLastLineup } from "@/lib/telegram-sync";
import { parseLineupText } from "@/lib/squad";

const fa2en = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
/**
 * A substitute who came on: "(ورود)", "(ورودی)", "(بازی کرد)", "(تعویضی)", "(وارد شد)" anywhere in
 * the line, or the same word at its end without brackets ("۱۰ احمدرضا محمدنژاد ورودی").
 */
const CAME_ON = /[(（[]\s*(?:ورودی?|بازی\s*کرده?|تعویضی|وارد\s*شده?)\s*[)）\]]|\s(?:ورودی?|بازی\s*کرده?|تعویضی|وارد\s*شده?)\s*$/;
/** One player per line: "9 جواد آقایی پور (گل)", "(2 گل)" for two, "(c)" for the captain, "(ورود)" for a substitute who came on. */
const players = (text: string): SheetPlayer[] =>
  text
    .split("\n")
    .map((line) => {
      const m = fa2en(line).match(/\((\d+)?\s*گل\)/);
      const goals = m ? Number(m[1] ?? 1) : 0;
      const played = CAME_ON.test(line);
      const [p] = parseLineupText(line.replace(/\(([\d۰-۹]+)?\s*گل\)/, "").replace(new RegExp(CAME_ON, "g"), "").replace(/\s+/g, " ").trim());
      return p
        ? { ...(p.number ? { number: p.number } : {}), name: p.name, ...(p.captain ? { captain: true } : {}), ...(goals ? { goals } : {}), ...(played ? { played: true } : {}) }
        : undefined;
    })
    .filter((p): p is SheetPlayer => !!p && !!p.name);

/** "سرمربی: سعید دقیقی" per line. */
const pairs = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^([^:：]+)[:：]\s*(.+)$/);
      return m ? { role: m[1].trim(), name: m[2].trim() } : { role: "", name: l };
    });

/**
 * The commentary as edited in the form (one line each). A line whose text is unchanged keeps its
 * time; an edited line keeps the time of the line it replaced; a new one is now. Lines that came
 * from the channel while the form was open (not in `shownIds`) are kept.
 */
function commentaryFrom(saved: CommentaryLine[], shownIds: string, text: string): CommentaryLine[] {
  const shown = new Set(shownIds.split(/\s+/).filter(Boolean));
  const before = saved.filter((l) => shown.has(l.id));
  const texts = text
    .split("\n")
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const used = new Set<string>();
  const now = Date.now();
  const out = texts.map((t, i): CommentaryLine => {
    const same = before.find((l) => l.text === t && !used.has(l.id));
    // Edited: the line in the same place whose old text is gone.
    const edited = before[i] && !used.has(before[i].id) && !texts.includes(before[i].text) ? before[i] : undefined;
    const old = same ?? edited;
    if (old) {
      used.add(old.id);
      return { ...old, text: t };
    }
    return { id: `admin:${now}-${i}`, at: new Date(now + i).toISOString(), text: t };
  });
  return [...out, ...saved.filter((l) => !shown.has(l.id))];
}

export async function saveReport(fd: FormData) {
  await requireAccess("squad");
  const old = str(fd, "old");
  const back = `/admin/match-reports/${old ? encodeURIComponent(old) : "new"}/`;
  const f = getLeague().fixtures.find((x) => fixtureKey(x) === str(fd, "fixture"));
  if (!f) redirect(withError(back, "بازی را از فهرست انتخاب کنید."));
  const side = (s: "home" | "away") => ({
    team: str(fd, `${s}_team`) || f[s],
    kit: { shirt: str(fd, `${s}_shirt`) || undefined, shorts: str(fd, `${s}_shorts`) || undefined, socks: str(fd, `${s}_socks`) || undefined },
    starters: players(str(fd, `${s}_starters`)),
    subs: players(str(fd, `${s}_subs`)),
    staff: pairs(str(fd, `${s}_staff`)),
  });
  const home = side("home");
  const away = side("away");
  if (!home.starters.length && !away.starters.length) redirect(withError(back, "دست‌کم ترکیب اصلی یکی از تیم‌ها را وارد کنید."));
  const reports = getReports();
  const existing = reports.find((r) => r.id === old);
  // A report started from a sheet photo keeps that photo unless another one is uploaded.
  const fromDraft = str(fd, "draft_sheet");
  let sheetImage = /^\/uploads\/[\w\p{L}\/.-]+$/u.test(fromDraft) && !fromDraft.includes("..") ? fromDraft : existing?.sheetImage;
  const upload = file(fd, "sheet");
  if (upload) {
    try {
      sheetImage = await saveUploadAsWebp(upload, 2000);
    } catch (e) {
      redirect(withError(back, (e as Error).message));
    }
  }
  if (fd.get("remove_sheet") === "on") sheetImage = undefined;
  const report: MatchReport = {
    id: existing?.id ?? reportId(f.round, f.home, f.away, f.date),
    round: f.round,
    matchNo: num(fd, "matchNo") || undefined,
    competition: str(fd, "competition") || undefined,
    date: f.date,
    city: str(fd, "city") || undefined,
    venue: str(fd, "venue") || f.venue || undefined,
    weather: str(fd, "weather") || undefined,
    home,
    away,
    officials: pairs(str(fd, "officials")),
    sheetImage,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  if (!existing && reports.some((r) => r.id === report.id)) redirect(withError(back, "برای این بازی گزارش ثبت شده است؛ همان را ویرایش کنید."));
  saveReports(existing ? reports.map((r) => (r.id === existing.id ? report : r)) : [report, ...reports]);
  saveCommentary(fixtureKey(f), commentaryFrom(getCommentary(f), str(fd, "commentary_ids"), str(fd, "commentary")));
  if (str(fd, "draft_sheet")) saveDraft(null);
  redirect(`/admin/match-reports/${encodeURIComponent(report.id)}/?ok=saved`);
}

export async function deleteReport(fd: FormData) {
  await requireAccess("squad");
  saveReports(getReports().filter((r) => r.id !== str(fd, "id")));
  forgetReport(str(fd, "id"));
  redirect("/admin/match-reports/?ok=deleted");
}

/**
 * Upload of the match-sheet photo: read it (OCR), build a draft and open the editor with it,
 * on the existing report of that match if there is one.
 */
export async function readSheetUpload(fd: FormData) {
  await requireAccess("squad");
  const back = "/admin/match-reports/";
  const upload = file(fd, "sheet");
  if (!upload) redirect(withError(back, "عکس برگهٔ گزارش مسابقه را انتخاب کنید."));
  if (upload.size > MAX_UPLOAD_BYTES) redirect(withError(back, "حجم فایل بیشتر از ۲۵ مگابایت است."));
  if (!(await ocrAvailable()))
    redirect(withError(back, "برنامهٔ خواندن متن (tesseract) روی سرور نصب نیست. یک بار deploy/update.sh را اجرا کنید."));
  let target = "new";
  try {
    const sheetImage = await saveUploadAsWebp(upload, 2000);
    const raw = await readSheet(Buffer.from(await upload.arrayBuffer()));
    const draft = draftFromSheet(raw, sheetImage);
    saveDraft(draft);
    target = draftTarget(draft);
  } catch (e) {
    redirect(withError(back, `خواندن برگه نشد: ${(e as Error).message}`));
  }
  redirect(`/admin/match-reports/${encodeURIComponent(target)}/?draft=1`);
}

/** «خواندن دوباره از کانال»: the last #ترکیب post's photos, read again (after a failed try). */
export async function rereadChannelSheet() {
  await requireAccess("squad");
  const r = await rereadLastLineup();
  if (!r.ok) redirect(withError("/admin/match-reports/", `خواندن دوباره نشد: ${r.error}`));
  redirect(`/admin/match-reports/${encodeURIComponent(r.target)}/?draft=1`);
}

export async function dropDraft() {
  await requireAccess("squad");
  saveDraft(null);
  redirect("/admin/match-reports/");
}
