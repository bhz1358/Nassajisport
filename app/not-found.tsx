import type { Metadata } from "next";
import NotFoundText from "./(site)/not-found";

export const metadata: Metadata = { title: { absolute: "صفحه پیدا نشد" }, robots: { index: false } };

/** For addresses outside the site's own pages (e.g. the panel, to someone who isn't signed in). */
export default function NotFound() {
  return <NotFoundText />;
}
