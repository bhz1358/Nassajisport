import { useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";

export default function NotFound() {
  const tr = useTr();
  return (
    <section className="not-found">
      <h1>{tr("صفحه پیدا نشد")}</h1>
      <p className="muted">{tr("ممکن است این مطلب جابه‌جا یا حذف شده باشد.")}</p>
      <Link href="/">{tr("بازگشت به صفحه اصلی")}</Link>
    </section>
  );
}
