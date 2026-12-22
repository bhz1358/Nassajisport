"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { str, withError } from "@/lib/form";
import { addNotice, deleteNotice, noticeUrl } from "@/lib/notices";

const BACK = "/admin/notify/";

export async function sendNotice(fd: FormData) {
  const me = await requireAccess("publish");
  const title = str(fd, "title").slice(0, 80) || "نساجی اسپرت";
  const body = str(fd, "body").slice(0, 400);
  if (!body) redirect(withError(BACK, "متن اعلان را بنویسید."));
  const link = str(fd, "url");
  const url = noticeUrl(link, process.env.SITE_URL || "https://nassajisport.com");
  if (link && !url) redirect(withError(BACK, "لینک باید یکی از صفحه‌های همین سایت باشد، مثلاً /league/ یا https://nassajisport.com/..."));
  addNotice({ title, body, url, by: me.username });
  redirect(`${BACK}?ok=${encodeURIComponent("اعلان ثبت شد؛ ظرف حدود ۱۵ دقیقه روی گوشی‌ها نمایش داده می‌شود.")}`);
}

export async function removeNotice(fd: FormData) {
  await requireAccess("publish");
  deleteNotice(Number(str(fd, "id")));
  redirect(`${BACK}?ok=deleted`);
}
