// The plain rules of sign-in by text message (no storage, no network): reading the provider's
// answer and the limits that keep strangers from spending the site's SMS credit.

export const CODE_MS = 5 * 60_000;
export const AGAIN_MS = 2 * 60_000;
export const TRIES = 5;
export const PER_PHONE = 5;
export const DAY_LIMIT = 300;

/** Sends of one Tehran day: all, and by phone. */
export type SmsDay = { day: string; total: number; phones: Record<string, { n: number; last: number }> };

/** Why no message can go to this phone now, or undefined. `wait`: seconds left. */
export function smsRefusal(d: SmsDay, phone: string, limit: number, now: number): { why: "wait"; wait: number } | { why: "phone" | "day" } | undefined {
  const p = d.phones[phone];
  if (p && now - p.last < AGAIN_MS) return { why: "wait", wait: Math.ceil((AGAIN_MS - (now - p.last)) / 1000) };
  if (p && p.n >= PER_PHONE) return { why: "phone" };
  if (d.total >= limit) return { why: "day" };
}

export const countSms = (d: SmsDay, phone: string, now: number): SmsDay => ({
  ...d,
  total: d.total + 1,
  phones: { ...d.phones, [phone]: { n: (d.phones[phone]?.n ?? 0) + 1, last: now } },
});

export type SmsAnswer = { code?: string; status: string } | { error: string };

/**
 * Melipayamak's console answers 200 for most failures too. A one-time code (`otp`) went out only
 * when the answer carries it; a pattern message (`shared`) only when it has a real message id
 * (small numbers are error codes).
 */
export function readSmsAnswer(kind: "otp" | "shared", http: number, body: string): SmsAnswer {
  let j: { code?: unknown; recId?: unknown; status?: unknown } | null = null;
  try {
    j = JSON.parse(body);
  } catch {
    /* an error page */
  }
  const status = typeof j?.status === "string" ? j.status.slice(0, 200) : "";
  if (http >= 200 && http < 300 && j) {
    const code = String(j.code ?? "");
    if (kind === "otp" && /^\d{4,8}$/.test(code)) return { code, status };
    if (kind === "shared" && /^\d+$/.test(String(j.recId ?? "")) && Number(j.recId) > 1000) return { status };
  }
  return { error: status || `HTTP ${http}` };
}
