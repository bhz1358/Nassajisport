// The site owner's private chat with the Telegram bot, for messages about the site (new fan
// reports). A bot can't write to a @username: the owner writes to the bot once, Telegram itself
// says which account sent it, and from then on that chat is remembered (until unlinked in the panel).

import { readStore, writeStore } from "./store";

export const OWNER_USERNAME = "behzadghodsi";

type OwnerState = {
  chatId?: number;
  linkedAt?: string;
  /** Fan reports the owner hasn't been told about yet (Telegram unreachable, or not linked). */
  queue: string[];
  lastSent?: string;
  lastError?: string;
};

export const ownerState = () => readStore<OwnerState>("owner-telegram", () => ({ queue: [] }));
export const saveOwner = (patch: Partial<OwnerState>) => writeStore("owner-telegram", { ...ownerState(), ...patch });

/** Remembers the chat when the message is from the owner's account; true only the first time. */
export function linkOwner(username: string | undefined, chatId: number): boolean {
  if (ownerState().chatId || username?.toLowerCase() !== OWNER_USERNAME) return false;
  saveOwner({ chatId, linkedAt: new Date().toISOString(), lastError: undefined });
  return true;
}
