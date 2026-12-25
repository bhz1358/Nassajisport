"use client";

import { useTr } from "@/lib/i18n/client";
import { useRef, useState } from "react";

const MB = 1024 * 1024;
const MAX_VIDEO = 30 * MB;
const MAX_PHOTO = 15 * MB;
const MAX_TOTAL = 60 * MB;

export function ReporterForm({ name }: { name: string }) {
  const tr = useTr();
  const fa = (n: number) => n.toLocaleString(tr.lang === "fa" ? "fa-IR" : "en-US", { maximumFractionDigits: 1 });
  const form = useRef<HTMLFormElement>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState(false);

  function pickPhotos(list: FileList | null) {
    setError("");
    const files = [...(list ?? [])];
    if (files.length > 6) return setError(tr("حداکثر ۶ عکس انتخاب کنید."));
    const big = files.find((f) => f.size > MAX_PHOTO);
    if (big) return setError(tr("عکس «{0}» بیشتر از ۱۵ مگابایت است.", big.name));
    setPhotos(files);
  }

  function pickVideo(input: HTMLInputElement) {
    setError("");
    const f = input.files?.[0] ?? null;
    if (f && f.size > MAX_VIDEO) {
      input.value = "";
      setVideo(null);
      return setError(tr("حجم ویدیو {0} مگابایت است؛ حداکثر ۳۰ مگابایت مجاز است. ویدیو را کوتاه‌تر کنید یا با کیفیت کمتر بگیرید.", fa(f.size / MB)));
    }
    setVideo(f);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (progress !== null) return;
    const fd = new FormData(e.currentTarget);
    fd.delete("photos");
    fd.delete("video");
    for (const p of photos) fd.append("photos", p);
    if (video) fd.append("video", video);
    const total = photos.reduce((s, p) => s + p.size, 0) + (video?.size ?? 0);
    if (total > MAX_TOTAL) return setError(tr("حجم همهٔ فایل‌ها روی هم بیشتر از ۶۰ مگابایت است؛ چند عکس را کم کنید."));
    if (!String(fd.get("text") ?? "").trim() && !photos.length && !video) return setError(tr("دست‌کم یک عکس، ویدیو یا متن گزارش بفرستید."));
    setError("");
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", tr.href("/go/fan-report/"));
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgress(Math.round((ev.loaded / ev.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      let res: { ok?: boolean; error?: string } = {};
      try {
        res = JSON.parse(xhr.responseText);
      } catch {
        /* nginx error page */
      }
      if (xhr.status === 413) return setError(tr("حجم فایل‌ها زیاد است؛ ویدیو حداکثر ۳۰ مگابایت."));
      if (!res.ok) return setError((res.error && tr(res.error)) || tr("ارسال نشد؛ دوباره امتحان کنید."));
      form.current?.reset();
      setPhotos([]);
      setVideo(null);
      setDone(true);
    };
    xhr.onerror = () => {
      setProgress(null);
      setError(tr("اتصال قطع شد؛ اینترنت را بررسی کنید و دوباره بفرستید."));
    };
    xhr.send(fd);
  }

  if (done)
    return (
      <div className="fan-reporter-done">
        <p>{tr("✅ گزارش شما رسید! بعد از بررسی تحریریه، اگر منتشر شود در «گزارش‌های من» همین صفحه می‌بینید.")}</p>
        <button type="button" className="btn" onClick={() => location.reload()}>{tr("فرستادن گزارش دیگر")}</button>
      </div>
    );

  return (
    <form ref={form} className="fan-reporter-form" onSubmit={submit}>
      <h2>{tr("ارسال گزارش")}</h2>
      <label>
        <span>{tr("عنوان *")}</span>
        <input name="title" required minLength={5} maxLength={120} placeholder={tr("مثلاً: حال و هوای سکوهای قائمشهر پیش از بازی با سپاهان")} />
      </label>
      <label>
        <span>{tr("گزارش شما")}</span>
        <textarea name="text" rows={6} maxLength={5000} placeholder={tr("چه دیدید؟ حال و هوای ورزشگاه، تعداد تماشاگران، لحظه‌های مهم…")} />
      </label>
      <label>
        <span>{tr.rich("عکس‌ها {0}", <small className="muted">{tr("(تا ۶ عکس)")}</small>)}</span>
        <input type="file" name="photos" accept="image/*" multiple onChange={(e) => pickPhotos(e.target.files)} />
        {photos.length > 0 && <small className="muted">{tr.rich("{0} عکس انتخاب شد", fa(photos.length))}</small>}
      </label>
      <label>
        <span>{tr.rich("ویدیو {0}", <small className="muted">{tr("(یکی، حداکثر ۳۰ مگابایت)")}</small>)}</span>
        <input type="file" name="video" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" onChange={(e) => pickVideo(e.currentTarget)} />
        {video && <small className="muted">{tr.rich("{0} مگابایت", video.size < MB ? tr("کمتر از ۱") : fa(video.size / MB))}</small>}
      </label>
      <label className="fan-reporter-own">{tr.rich("{0} این عکس‌ها و ویدیو را خودم گرفته‌ام و اجازهٔ انتشارشان را در نساجی اسپرت می‌دهم.", <input type="checkbox" name="own" required />)}</label>
      <p className="muted">{tr.rich("در صورت انتشار، نام «{0}» به عنوان خبرنگار هوادار کنار خبر می‌آید.", name)}</p>
      {error && <p className="fan-reporter-error" role="alert">{error}</p>}
      {progress !== null && (
        <div className="fan-reporter-progress" aria-live="polite">
          <div style={{ width: `${progress}%` }} />
          <span>{tr.rich("در حال ارسال… ٪{0}", fa(progress))}</span>
        </div>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={progress !== null}>
        {progress !== null ? tr("در حال ارسال…") : tr("ارسال گزارش")}
      </button>
    </form>
  );
}
