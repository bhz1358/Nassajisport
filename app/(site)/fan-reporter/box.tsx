import Link from "next/link";

/** Invitation to the «خبرنگار هوادار» page (home page side column, fan reports). */
export function FanReporterBox({ inline = false }: { inline?: boolean }) {
  return (
    <div className={`panel fan-reporter-cta${inline ? " is-inline" : ""}`}>
      <div>
        <strong>📸 خبرنگار هوادار شوید</strong>
        <p className="muted">عکس، ویدیو و گزارش خود از ورزشگاه را بفرستید؛ بهترین‌ها با نام شما منتشر می‌شود.</p>
      </div>
      <Link className="btn btn-primary" href="/fan-reporter/">
        ارسال گزارش
      </Link>
    </div>
  );
}
