import { useTr, getTr } from "@/lib/i18n/server";
import fs from "node:fs";
import type { Metadata } from "next";
import { APK_FILE, APK_URL } from "@/lib/app-stats";
import { shareMeta } from "@/lib/seo-site";
import { InstallOptions } from "../pwa";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("اپلیکیشن نساجی اسپرت");
  const description = tr("اپلیکیشن اندروید و وب‌اپ نساجی اسپرت: اخبار نساجی مازندران، نتایج زنده، جدول لیگ، پیش‌بینی و نمرهٔ هواداران روی گوشی.");
  return { title, description, alternates: tr.alt("/app/"), ...shareMeta({ tr, title, description, url: "/app/" }) };
}

const hasApk = () => fs.existsSync(APK_FILE);

export default function AppPage() {
  const tr = useTr();
  return (
    <div className="app-page">
      <header className="app-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={112} height={112} />
        <h1 className="page-title">{tr("اپلیکیشن نساجی اسپرت")}</h1>
        <p>{tr("اخبار نساجی، نتایج زنده، جدول لیگ، پیش‌بینی و نمرهٔ هواداران؛ با یک لمس از صفحهٔ گوشی.")}</p>
      </header>
      <InstallOptions apk={hasApk() ? APK_URL : undefined} />
    </div>
  );
}
