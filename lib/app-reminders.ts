// Prediction-contest reminders as app notifications: when the Android app (1.2+) asks
// for new messages it sends the signed-in fan's cookie, and a fan whose first match of
// the day they haven't predicted kicks off within two hours gets one reminder that day.
// Same rule as the Bale reminders (lib/reminder-plan.ts); each channel keeps its own count.

import type { Fan } from "./fans";
import { faTime } from "./format";
import { getLeague } from "./league";
import { getPredictions } from "./predictions";
import { dueReminders, tehranDay } from "./reminder-plan.ts";
import { reminderState } from "./reminders";
import { readStore, writeStore } from "./store";

type Sent = Record<string, string>; // `${fanId}|${day}` → when sent
const STORE = "app-reminders";

export const appRemindersSent = () => readStore<Sent>(STORE, () => ({}));

/** The reminder this fan should get now, if any; marks it sent. */
export function takeAppReminder(fan: Fan, now = Date.now()) {
  if (fan.remind === false || fan.blocked || !reminderState().enabled) return undefined;
  const sent = appRemindersSent();
  const [due] = dueReminders(getLeague().fixtures, [{ ...fan, chat: 1 }], getPredictions(), new Set(Object.keys(sent)), now);
  if (!due) return undefined;
  const keep = tehranDay(now - 7 * 86_400_000);
  const next: Sent = Object.fromEntries(Object.entries(sent).filter(([k]) => k.split("|")[1] >= keep));
  next[`${fan.id}|${due.day}`] = new Date(now).toISOString();
  writeStore(STORE, next);
  const lines = due.matches.map((f) => `${f.home} – ${f.away} (ساعت ${faTime(f.date)})`).join("، ");
  return {
    // A number of its own per fan and day, apart from the panel's messages.
    id: Number(due.day.replace(/-/g, "")),
    title: "⏰ یادآوری مسابقهٔ پیش‌بینی",
    body: `${due.matches.length > 1 ? "این بازی‌ها را" : "این بازی را"} هنوز پیش‌بینی نکرده‌اید: ${lines}. پیش‌بینی تا شروع بازی باز است.`,
    url: "/predict/?source=reminder",
  };
}

/** How many fans got an app reminder on a Tehran day. */
export const appRemindersOn = (day: string) => Object.keys(appRemindersSent()).filter((k) => k.endsWith(`|${day}`)).length;
