import { getPanelUser } from "@/lib/auth";
import { fanVia, getFans, isRegistered } from "@/lib/fans";
import { getPredictions } from "@/lib/predictions";
import { can } from "@/lib/roles";

export const dynamic = "force-dynamic";

/** The fans' database as a CSV file Excel opens in Persian (UTF-8 with BOM). Admins only. */
export async function GET(req: Request) {
  const user = await getPanelUser();
  if (!user || !can(user.role, "users")) return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const f = url.searchParams.get("f") ?? "all";
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const preds = new Map<string, number>();
  for (const p of getPredictions()) preds.set(p.fanId, (preds.get(p.fanId) ?? 0) + 1);
  const rows = getFans()
    .filter(
      (x) =>
        (f === "all" || (f === "registered" && isRegistered(x)) || (f === "incomplete" && !isRegistered(x)) || (f === "photo" && !!x.avatar) || (f === "blocked" && !!x.blocked)) &&
        (!q || `${x.firstName ?? ""} ${x.lastName ?? ""} ${x.name} ${x.phone}`.toLowerCase().includes(q)),
    )
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  // A cell starting with = + - @ would run as a formula in Excel: prefix it.
  const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = ["نام", "نام خانوادگی", "نام نمایشی", "شماره موبایل", "ورود با", "عضویت", "آخرین ورود", "تعداد ورود", "پیش‌بینی‌ها", "عکس", "وضعیت"];
  const lines = rows.map((x) =>
    [
      x.firstName ?? "",
      x.lastName ?? "",
      x.name,
      x.phone,
      fanVia(x),
      x.createdAt?.slice(0, 16).replace("T", " ") ?? "",
      x.lastLoginAt?.slice(0, 16).replace("T", " ") ?? "",
      x.loginCount ?? "",
      preds.get(x.id) ?? 0,
      x.avatar ? "دارد" : "",
      x.blocked ? "غیرفعال" : isRegistered(x) ? "ثبت‌نام کامل" : "ثبت‌نام ناقص",
    ].map(cell).join(","),
  );
  const csv = "﻿" + [head.map(cell).join(","), ...lines].join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nassajisport-fans-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
