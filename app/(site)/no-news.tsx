import { useTr } from "@/lib/i18n/server";

/** English and Arabic: nothing translated here yet; the Persian news is one tap away. */
export function NoNews({ path = "/" }: { path?: string }) {
  const tr = useTr();
  if (tr.lang === "fa") return null;
  return (
    <p className="panel lang-note">
      {tr("خبرهای این بخش هنوز ترجمه نشده است.")} <a href={path}>{tr("خواندن خبرها به فارسی")}</a>
    </p>
  );
}

/** Above a post in English or Arabic: that it is a machine translation, or not translated yet. */
export function TranslationNote({ path, untranslated, edited }: { path: string; untranslated: boolean; edited: boolean }) {
  const tr = useTr();
  return (
    <p className="lang-note is-post">
      {untranslated ? tr("این خبر هنوز ترجمه نشده و به فارسی نمایش داده می‌شود.") : edited ? tr("ترجمه از فارسی.") : tr("ترجمهٔ خودکار از فارسی.")} <a href={path}>{tr("متن اصلی فارسی")}</a>
    </p>
  );
}
