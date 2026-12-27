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

/** What Melipayamak's result numbers mean (the ones an admin can do something about). */
const PANEL_ERRORS: Record<string, string> = {
  "0": "نام کاربری یا کلید (APIKey) درست نیست",
  "2": "اعتبار پنل پیامک کافی نیست",
  "6": "سامانهٔ ملی پیامک در حال به‌روزرسانی است",
  "7": "متن پیامک کلمهٔ فیلترشده دارد",
  "10": "کاربر پنل پیامک فعال نیست",
  "35": "شماره در لیست سیاه مخابرات است یا اطلاعات درست نیست",
  "-1": "دسترسی وب‌سرویس برای این پنل فعال نیست",
  "-4": "شمارهٔ پترن (bodyId) درست نیست یا هنوز تأیید نشده است",
  "-5": "تعداد متغیرهای پترن با متن فرستاده‌شده نمی‌خواند؛ پترن باید فقط یک متغیر داشته باشد",
  "-108": "نشانی (IP) سرور در ملی پیامک بسته شده است",
  "-109": "نشانی (IP) سرور باید در تنظیمات وب‌سرویس ملی پیامک مجاز شود",
  "-110": "به‌جای رمز پنل باید کلید (APIKey) داده شود",
};

/** The answer of the panel's own web service: sent only with RetStatus 1 and a long message id. */
export function readPanelAnswer(http: number, body: string): SmsAnswer {
  let j: { Value?: unknown; RetStatus?: unknown; StrRetStatus?: unknown } | null = null;
  try {
    j = JSON.parse(body);
  } catch {
    /* an error page */
  }
  if (!j || typeof j !== "object") return { error: `HTTP ${http}` };
  const value = String(j.Value ?? "").trim();
  if (http >= 200 && http < 300 && Number(j.RetStatus) === 1 && /^\d{5,}$/.test(value)) return { status: "" };
  const known = PANEL_ERRORS[value] ?? (Number(j.RetStatus) === 0 ? PANEL_ERRORS["0"] : undefined);
  const raw = [`RetStatus ${j.RetStatus ?? "-"}`, value && `Value ${value}`, j.StrRetStatus].filter(Boolean).join("، ");
  return { error: `${known ? `${known} ` : ""}(${raw})`.slice(0, 200) };
}
