import { useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { SectionHeader } from "../components";
import { seasonTable } from "@/lib/predictions";
import { Podium } from "./ui";

/** Home page: the contest's first three of the season with their photos and cups. */
export function TopFans() {
  const tr = useTr();
  const rows = seasonTable();
  return (
    <section className="panel top-fans">
      <SectionHeader title={tr("🏆 برترین‌های پیش‌بینی")} href="/predict/table/" />
      {rows.length ? (
        <Podium rows={rows} />
      ) : (
        <p className="muted predict-empty">{tr.rich("هنوز امتیازی ثبت نشده است. {0}", <Link href="/predict/">{tr("اولین نفر باشید!")}</Link>)}</p>
      )}
    </section>
  );
}
