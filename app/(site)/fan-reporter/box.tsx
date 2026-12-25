import { useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";

/** Invitation to the «خبرنگار هوادار» page (home page side column, fan reports). */
export function FanReporterBox({ inline = false }: { inline?: boolean }) {
  const tr = useTr();
  return (
    <div className={`panel fan-reporter-cta${inline ? " is-inline" : ""}`}>
      <div>
        <strong>{tr("📸 خبرنگار هوادار شوید")}</strong>
        <p className="muted">{tr("عکس، ویدیو و گزارش خود از ورزشگاه را بفرستید؛ بهترین‌ها با نام شما منتشر می‌شود.")}</p>
      </div>
      <Link className="btn btn-primary" href="/fan-reporter/">{tr("ارسال گزارش")}</Link>
    </div>
  );
}
