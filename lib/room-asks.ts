// Answering a fan's request to open voice rooms from Telegram: the two buttons under the notice
// (lib/fan-report-notice.ts). Only the people chosen in the panel, from their own chat, may answer.

import { getFans } from "./fans";
import { getRecipients, wantsRooms } from "./owner-chat";
import { tellHostAnswer } from "./room-invites";
import { canHost, getVoice, setHost } from "./voice";

export const askButtons = (fanId: string) => ({
  inline_keyboard: [[{ text: "✅ تأیید", callback_data: `room:yes:${fanId}` }, { text: "❌ رد", callback_data: `room:no:${fanId}` }]],
});

/** What a pressed button did: `text` for the person, `done` when the buttons have served their purpose. */
export function answerRoomAsk(data: string, fromId: number, chatId: number): { text: string; done: boolean } | undefined {
  const m = data.match(/^room:(yes|no):([\w-]+)$/);
  if (!m) return;
  // In a private chat the chat's id is the person's id.
  if (fromId !== chatId || !getRecipients().some((p) => p.chatId === chatId && wantsRooms(p))) return { text: "شما اجازهٔ این کار را ندارید.", done: false };
  const yes = m[1] === "yes";
  const fan = getFans().find((f) => f.id === m[2]);
  if (!fan) return { text: "این هوادار دیگر عضو سایت نیست.", done: true };
  if (!getVoice().asks?.includes(fan.id)) return { text: canHost(fan.id) ? "قبلاً تأیید شده است." : "قبلاً به این درخواست جواب داده شده است.", done: true };
  setHost(fan.id, yes);
  void tellHostAnswer(fan, yes).catch((e) => console.error("voice answer:", (e as Error).message));
  return { text: yes ? "✅ تأیید شد؛ این هوادار می‌تواند اتاق بسازد." : "❌ رد شد.", done: true };
}

/** Someone who can answer in Telegram has a request waiting. */
export const asksWaiting = () => !!getVoice().asks?.length && getRecipients().some((p) => p.chatId && wantsRooms(p));
