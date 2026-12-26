import type { Metadata } from "next";
import { getTr } from "@/lib/i18n/server";
import { getNews } from "@/lib/content";
import { FAN_CATEGORY } from "@/lib/fan-reports";
import { shareMeta } from "@/lib/seo-site";
import { SectionHeader } from "../components";
import { FanReporterBox } from "../fan-reporter/box";
import { FanTile } from "../home";
import { FanClub } from "./club";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("باشگاه هواداران نساجی");
  const description = tr("پیش‌بینی بازی‌ها، نمره به بازیکنان، نساجی‌شناسی، پیام به تیم و گزارش‌های هواداران نساجی مازندران در یک صفحه.");
  return { title, description, alternates: tr.alt("/fans/"), ...shareMeta({ tr, title, description, url: "/fans/" }) };
}

/** The fans' tab of the bottom menu. */
export default async function FansPage() {
  const tr = await getTr();
  const posts = tr.posts(getNews().filter((p) => p.categories.includes(FAN_CATEGORY.slug)).slice(0, 5));
  return (
    <>
      <FanClub page />
      <section className="hsec">
        <SectionHeader title={tr("خبرنگار هوادار")} href={posts.length ? `/category/${FAN_CATEGORY.slug}/` : undefined} />
        <FanReporterBox inline />
        {posts.length > 0 && <div className="hrail is-tall">{posts.map((p) => <FanTile key={p.id} post={p} />)}</div>}
      </section>
    </>
  );
}
