// Jobs that run on their own while the server is up (started once from instrumentation.ts).

import { addGivenAds } from "./given-ads";
import { maybeNightlyBackup } from "./backup";
import { flushReportNotices } from "./fan-report-notice";
import { sendFinishedStories } from "./story-send";
import { styleSquadPhotos } from "./player-photos";
import { runReminders } from "./reminders";
import { maybeTelegramSync } from "./telegram-sync";
import { runTranslator } from "./translate";

const EVERY_MS = 5 * 60_000;

export function startScheduler() {
  const g = globalThis as { __nassajiScheduler?: boolean };
  if (g.__nassajiScheduler) return;
  g.__nassajiScheduler = true;
  try {
    addGivenAds();
  } catch (e) {
    console.error("ads:", (e as Error).message);
  }
  const tick = async () => {
    await runReminders().catch((e) => console.error("reminders:", (e as Error).message));
    await flushReportNotices().catch((e) => console.error("report notices:", (e as Error).message));
    await maybeNightlyBackup().catch((e) => console.error("backup:", (e as Error).message));
    await sendFinishedStories().catch((e) => console.error("story:", (e as Error).message));
    // The channel (news, and #ترکیب on match days) is read even when nobody visits the site.
    maybeTelegramSync();
    // Not waited for: a round over many posts can take longer than the time between two ticks.
    void runTranslator().catch((e) => console.error("translate:", (e as Error).message));
    await styleSquadPhotos().catch((e) => console.error("player photos:", (e as Error).message));
  };
  setTimeout(tick, 30_000).unref();
  setInterval(tick, EVERY_MS).unref();
}
