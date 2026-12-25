import { getTr } from "@/lib/i18n/server";
import { noticeReport } from "@/lib/fan-report-notice";
import { createFanReport } from "@/lib/fan-reports";
import { currentFan, isRegistered } from "@/lib/fans";

// The «خبرنگار هوادار» form sends here (multipart, with upload progress in the page).
export const maxDuration = 300;

export async function POST(req: Request) {
  const tr = await getTr();
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 403 });
  const fan = await currentFan();
  if (!fan) return Response.json({ error: tr("برای فرستادن گزارش اول وارد حساب هواداری خود شوید.") }, { status: 401 });
  if (!isRegistered(fan)) return Response.json({ error: tr("اول ثبت‌نام خود را کامل کنید (نام و نام خانوادگی).") }, { status: 403 });
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return Response.json({ error: tr("فایل‌ها کامل نرسید؛ دوباره امتحان کنید. حجم کل باید کمتر از ۶۰ مگابایت باشد.") }, { status: 400 });
  }
  const files = (k: string) => fd.getAll(k).filter((v): v is File => v instanceof File);
  if (fd.get("own") !== "on") return Response.json({ error: tr("تأیید کنید که عکس‌ها و ویدیو را خودتان گرفته‌اید.") }, { status: 400 });
  try {
    const report = await createFanReport({
      fanId: fan.id,
      fanName: fan.name || `${fan.firstName} ${fan.lastName}`,
      title: String(fd.get("title") ?? ""),
      text: String(fd.get("text") ?? ""),
      photos: files("photos"),
      video: files("video")[0],
    });
    noticeReport(report.id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: tr((e as Error).message) }, { status: 400 });
  }
}
