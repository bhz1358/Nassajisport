"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useMemo } from "react";
import { stripLang, type Lang } from "./config";
import { makeTr, trKey, type BaseTr, type Messages } from "./tr";

const Ctx = createContext<BaseTr>(makeTr("fa", () => undefined));

/** Gives client components the page's language and only the texts they use (none for Persian). */
export function I18nProvider({ lang, messages, children }: { lang: Lang; messages: Messages; children: React.ReactNode }) {
  const tr = useMemo(() => makeTr(lang, (k) => messages[k] ?? messages[trKey(k)]), [lang, messages]);
  return <Ctx.Provider value={tr}>{children}</Ctx.Provider>;
}

export const useTr = () => useContext(Ctx);

/** next/link that stays in the visitor's language. */
export default function Link({ href, ...rest }: Omit<React.ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return <NextLink href={useTr().href(href)} {...rest} />;
}

/** The address without /en or /ar, to compare with the site's own addresses. */
export const useSitePath = () => stripLang(usePathname());

export function useSiteRouter() {
  const router = useRouter();
  const tr = useTr();
  return useMemo(
    () => ({
      push: (u: string, o?: { scroll?: boolean }) => router.push(tr.href(u), o),
      replace: (u: string) => router.replace(tr.href(u)),
      refresh: () => router.refresh(),
    }),
    [router, tr],
  );
}
