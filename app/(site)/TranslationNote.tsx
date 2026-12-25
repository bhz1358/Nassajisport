import { useTr } from "@/lib/i18n/server";

/** Above a post in English or Arabic: that it is a machine translation, or not translated yet. */
export function TranslationNote({ path, untranslated, edited }: { path: string; untranslated: boolean; edited: boolean }) {
  const tr = useTr();
  return (
    <p className="lang-note is-post">
      {untranslated ? tr("این خبر هنوز ترجمه نشده و به فارسی نمایش داده می‌شود.") : edited ? tr("ترجمه از فارسی.") : tr("ترجمهٔ خودکار از فارسی.")} <a href={path}>{tr("متن اصلی فارسی")}</a>
    </p>
  );
}
