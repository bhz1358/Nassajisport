// Who is invited to a voice room, and how: the plain rules (no storage, no network).

export type Via = "bale" | "telegram" | "sms";
export const VIAS: Via[] = ["bale", "telegram", "sms"];
export const VIA_NAME: Record<Via, string> = { bale: "بله", telegram: "تلگرام", sms: "پیامک" };

export type InviteFan = {
  id: string;
  firstName?: string;
  lastName?: string;
  blocked?: boolean;
  remind?: boolean;
  baleId?: number;
  baleChat?: number;
  tgId?: number;
  tgChat?: number;
  sms?: boolean;
};

/** One message per fan, where they signed up: Bale, else Telegram, else a text message. */
export function inviteVia(f: InviteFan, can: Record<Via, boolean>): Via | undefined {
  if (can.bale && (f.baleChat ?? f.baleId)) return "bale";
  if (can.telegram && (f.tgChat ?? f.tgId)) return "telegram";
  if (can.sms && f.sms) return "sms";
}

/** Why this fan gets no invitation, or undefined. */
export function noInvite(f: InviteFan, can: Record<Via, boolean>): "blocked" | "incomplete" | "off" | "unreachable" | undefined {
  if (f.blocked) return "blocked";
  if (!f.firstName?.trim() || !f.lastName?.trim()) return "incomplete";
  if (f.remind === false) return "off";
  if (!inviteVia(f, can)) return "unreachable";
}

/** Automatic invitations one fan gets in a day at most; what the admin sends by hand isn't counted. */
export const AUTO_PER_DAY = 2;
export type AutoDay = { day: string; n: Record<string, number> };

/** The fans to write to, by channel: each once, not the host, not those invited to this room before. */
export function planInvites(fans: InviteFan[], wanted: "all" | string[], o: { can: Record<Via, boolean>; host: string; invited: string[]; auto?: AutoDay }): Record<Via, string[]> {
  const out: Record<Via, string[]> = { bale: [], telegram: [], sms: [] };
  const pick = wanted === "all" ? undefined : new Set(wanted);
  const before = new Set(o.invited);
  for (const f of fans) {
    if ((pick && !pick.has(f.id)) || f.id === o.host || before.has(f.id) || noInvite(f, o.can)) continue;
    if (o.auto && (o.auto.n[f.id] ?? 0) >= AUTO_PER_DAY) continue;
    out[inviteVia(f, o.can)!].push(f.id);
  }
  return out;
}

/** A failure that is only about this fan (closed the bot, on the operators' blacklist), not the channel. */
export const onlyThisFan = (error: string) => /بسته است|لیست سیاه|blocked|deactivated|chat not found|can't initiate|user not found/i.test(error);

/** A room's title as a pattern variable: the panel's web service splits variables at «;». */
export const smsTitle = (title: string) => title.replace(/[;؛]/g, "،").replace(/\s+/g, " ").trim();
