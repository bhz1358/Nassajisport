import { getTr } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import type { Metadata } from "next";
import NotFoundText from "./(site)/not-found";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return { title: { absolute: tr("صفحه پیدا نشد") }, robots: { index: false } };
}

/** For addresses outside the site's own pages (e.g. the panel, to someone who isn't signed in). */
export default async function NotFound() {
  const { lang } = await getTr();
  return (
    <I18nProvider lang={lang} messages={{}}>
      <NotFoundText />
    </I18nProvider>
  );
}
