import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import { InstallOptions } from "../pwa";

export function generateMetadata(): Metadata {
  const title = "اپلیکیشن نساجی اسپرت";
  const description = "اپلیکیشن اندروید و وب‌اپ نساجی اسپرت: اخبار نساجی مازندران، نتایج زنده، جدول لیگ، پیش‌بینی و نمرهٔ هواداران روی گوشی.";
  return { title, description, alternates: { canonical: "/app/" }, ...shareMeta({ title, description, url: "/app/" }) };
}

/** The Android app file, when it is on the server (public/download/). */
const APK = "/download/nassajisport.apk";
const hasApk = () => fs.existsSync(path.join(process.cwd(), "public", APK));

export default function AppPage() {
  return (
    <div className="app-page">
      <header className="app-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={112} height={112} />
        <h1 className="page-title">اپلیکیشن نساجی اسپرت</h1>
        <p>اخبار نساجی، نتایج زنده، جدول لیگ، پیش‌بینی و نمرهٔ هواداران؛ با یک لمس از صفحهٔ گوشی.</p>
      </header>
      <InstallOptions apk={hasApk() ? APK : undefined} />
    </div>
  );
}
