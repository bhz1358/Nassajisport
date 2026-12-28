// Jobs that run on their own while the server is up (started once from instrumentation.ts).

import { addGivenAds } from "./given-ads";
import { checkGoals } from "./goal-notices";
import { maybeLiveSync } from "./live-sync";
import { maybeNightlyBackup } from "./backup";
import { cleanWall } from "./fan-wall";
import { flushReportNotices } from "./fan-report-notice";
import { sendFinishedStories } from "./story-send";
import { styleSquadPhotos } from "./player-photos";
import { cleanRepeatedPhotos } from "./photo-cleanup";
import { runReminders } from "./reminders";
import { maybeTelegramSync } from "./telegram-sync";
import { runTranslator } from "./translate";
import { watchRoomAsks } from "./telegram-login";
import { flushInvites } from "./room-invites";
import { sweepRooms } from "./voice";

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
    try {
      cleanWall();
    } catch (e) {
      console.error("wall:", (e as Error).message);
    }
    await runReminders().catch((e) => console.error("reminders:", (e as Error).message));
    await flushReportNotices().catch((e) => console.error("report notices:", (e as Error).message));
    await maybeNightlyBackup().catch((e) => console.error("backup:", (e as Error).message));
    await sendFinishedStories().catch((e) => console.error("story:", (e as Error).message));
    await cleanRepeatedPhotos().catch((e) => console.error("photo copies:", (e as Error).message));
    // The channel (news, and #ترکیب on match days) is read even when nobody visits the site.
    maybeTelegramSync();
    // Not waited for: a round over many posts can take longer than the time between two ticks.
    void runTranslator().catch((e) => console.error("translate:", (e as Error).message));
    await styleSquadPhotos().catch((e) => console.error("player photos:", (e as Error).message));
  };
  // Match time: the live score and the goal notifications don't wait for a visitor.
  const live = () => {
    try {
      maybeLiveSync();
      checkGoals();
    } catch (e) {
      console.error("live:", (e as Error).message);
    }
    void flushInvites();
    // Goes on by itself after a restart while a request is waiting.
    void watchRoomAsks().catch((e) => console.error("room asks:", (e as Error).message));
    void sweepRooms().catch((e) => console.error("voice:", (e as Error).message));
  };
  setInterval(live, 60_000).unref();
  setTimeout(tick, 30_000).unref();
  setInterval(tick, EVERY_MS).unref();
}
