"use client";

import { useTr } from "@/lib/i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";

const AGAIN = 120;

/** Sign-in by text message: the number and a captcha, then the code from the message. */
export function SmsLogin({ onDone, onBack }: { onDone: (named: boolean) => void; onBack?: () => void }) {
  const tr = useTr();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const [pic, setPic] = useState(() => Date.now());
  const code = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (sent) code.current?.focus();
  }, [sent]);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  async function call(method: "POST" | "PUT", body: object) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(tr.href("/predict/login/sms/"), { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const r = await res.json();
      if (res.ok) return r;
      setError(r.error ?? tr("ورود فعلاً ممکن نیست."));
      if (r.again) back();
    } catch {
      setError(tr("اتصال به سایت برقرار نشد؛ دوباره امتحان کنید."));
    } finally {
      setBusy(false);
    }
  }
  /** To the number again, with a new picture (each works once). */
  function back() {
    setSent(null);
    setPic(Date.now());
  }

  async function ask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const captcha = new FormData(e.currentTarget).get("captcha");
    const r = await call("POST", { phone, captcha });
    if (!r) return setPic(Date.now());
    setSent(r.phone);
    setLeft(AGAIN);
  }
  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = await call("PUT", { code: new FormData(e.currentTarget).get("code") });
    if (r) onDone(r.named);
  }

  const problem = error && <p className="form-error" role="alert">{error}</p>;
  if (sent)
    return (
      <form className="bale-login sms-login" onSubmit={verify}>
        <p>{tr.rich("کد پیامک‌شده به {0} را بنویسید (تا ۵ دقیقه معتبر است).", <bdi dir="ltr">{tr.digits(sent)}</bdi>)}</p>
        <label>
          {tr("کد تأیید")}
          <input ref={code} name="code" className="sms-code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} dir="ltr" required />
        </label>
        {problem}
        <button className="btn btn-primary bale-start" disabled={busy}>{busy ? tr("لطفاً صبر کنید…") : tr("ورود")}</button>
        <button type="button" className="btn-link bale-switch" onClick={() => { setError(""); back(); }} disabled={left > 0}>
          {left > 0 ? tr("کد نیامد؟ {0} ثانیهٔ دیگر دوباره بگیرید", tr.num(left)) : tr("کد نیامد؟ دوباره بگیرید یا شماره را عوض کنید")}
        </button>
      </form>
    );
  return (
    <form className="bale-login sms-login" onSubmit={ask}>
      <label>
        {tr("شمارهٔ موبایل")}
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder={tr.digits("09123456789")} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} required />
      </label>
      <label>
        {tr("عددهای عکس")}
        <span className="sms-captcha">
          <input key={pic} name="captcha" inputMode="numeric" autoComplete="off" dir="ltr" maxLength={8} required />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${tr.href("/predict/login/captcha/")}?${pic}`} alt={tr("عکس پنج عدد برای تأیید")} width={165} height={54} />
          <button type="button" className="btn-link bale-switch" onClick={() => setPic(Date.now())}>{tr("عکس دیگر")}</button>
        </span>
      </label>
      {problem}
      <button className="btn btn-primary bale-start" disabled={busy}>{busy ? tr("لطفاً صبر کنید…") : tr("فرستادن کد")}</button>
      {onBack && <button type="button" className="btn-link bale-switch" onClick={onBack}>{tr("راه‌های دیگر ورود")}</button>}
    </form>
  );
}
