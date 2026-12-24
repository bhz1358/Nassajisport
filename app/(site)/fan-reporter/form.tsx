"use client";

import { useRef, useState } from "react";

const MB = 1024 * 1024;
const MAX_VIDEO = 30 * MB;
const MAX_PHOTO = 15 * MB;
const MAX_TOTAL = 60 * MB;
const fa = (n: number) => n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });

export function ReporterForm({ name }: { name: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState(false);

  function pickPhotos(list: FileList | null) {
    setError("");
    const files = [...(list ?? [])];
    if (files.length > 6) return setError("حداکثر ۶ عکس انتخاب کنید.");
    const big = files.find((f) => f.size > MAX_PHOTO);
    if (big) return setError(`عکس «${big.name}» بیشتر از ۱۵ مگابایت است.`);
    setPhotos(files);
  }

  function pickVideo(input: HTMLInputElement) {
    setError("");
    const f = input.files?.[0] ?? null;
    if (f && f.size > MAX_VIDEO) {
      input.value = "";
      setVideo(null);
      return setError(`حجم ویدیو ${fa(f.size / MB)} مگابایت است؛ حداکثر ۳۰ مگابایت مجاز است. ویدیو را کوتاه‌تر کنید یا با کیفیت کمتر بگیرید.`);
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
    if (total > MAX_TOTAL) return setError("حجم همهٔ فایل‌ها روی هم بیشتر از ۶۰ مگابایت است؛ چند عکس را کم کنید.");
    if (!String(fd.get("text") ?? "").trim() && !photos.length && !video) return setError("دست‌کم یک عکس، ویدیو یا متن گزارش بفرستید.");
    setError("");
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/go/fan-report/");
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgress(Math.round((ev.loaded / ev.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      let res: { ok?: boolean; error?: string } = {};
      try {
        res = JSON.parse(xhr.responseText);
      } catch {
        /* nginx error page */
      }
      if (xhr.status === 413) return setError("حجم فایل‌ها زیاد است؛ ویدیو حداکثر ۳۰ مگابایت.");
      if (!res.ok) return setError(res.error || "ارسال نشد؛ دوباره امتحان کنید.");
      form.current?.reset();
      setPhotos([]);
      setVideo(null);
      setDone(true);
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("اتصال قطع شد؛ اینترنت را بررسی کنید و دوباره بفرستید.");
    };
    xhr.send(fd);
  }

  if (done)
    return (
      <div className="fan-reporter-done">
        <p>✅ گزارش شما رسید! بعد از بررسی تحریریه، اگر منتشر شود در «گزارش‌های من» همین صفحه می‌بینید.</p>
        <button type="button" className="btn" onClick={() => location.reload()}>
          فرستادن گزارش دیگر
        </button>
      </div>
    );

  return (
    <form ref={form} className="fan-reporter-form" onSubmit={submit}>
      <h2>ارسال گزارش</h2>
      <label>
        <span>عنوان *</span>
        <input name="title" required minLength={5} maxLength={120} placeholder="مثلاً: حال و هوای سکوهای قائمشهر پیش از بازی با سپاهان" />
      </label>
      <label>
        <span>گزارش شما</span>
        <textarea name="text" rows={6} maxLength={5000} placeholder="چه دیدید؟ حال و هوای ورزشگاه، تعداد تماشاگران، لحظه‌های مهم…" />
      </label>
      <label>
        <span>عکس‌ها <small className="muted">(تا ۶ عکس)</small></span>
        <input type="file" name="photos" accept="image/*" multiple onChange={(e) => pickPhotos(e.target.files)} />
        {photos.length > 0 && <small className="muted">{fa(photos.length)} عکس انتخاب شد</small>}
      </label>
      <label>
        <span>ویدیو <small className="muted">(یکی، حداکثر ۳۰ مگابایت)</small></span>
        <input type="file" name="video" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm" onChange={(e) => pickVideo(e.currentTarget)} />
        {video && <small className="muted">{video.size < MB ? "کمتر از ۱" : fa(video.size / MB)} مگابایت</small>}
      </label>
      <label className="fan-reporter-own">
        <input type="checkbox" name="own" required /> این عکس‌ها و ویدیو را خودم گرفته‌ام و اجازهٔ انتشارشان را در نساجی اسپرت می‌دهم.
      </label>
      <p className="muted">در صورت انتشار، نام «{name}» به عنوان خبرنگار هوادار کنار خبر می‌آید.</p>
      {error && <p className="fan-reporter-error" role="alert">{error}</p>}
      {progress !== null && (
        <div className="fan-reporter-progress" aria-live="polite">
          <div style={{ width: `${progress}%` }} />
          <span>در حال ارسال… ٪{fa(progress)}</span>
        </div>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={progress !== null}>
        {progress !== null ? "در حال ارسال…" : "ارسال گزارش"}
      </button>
    </form>
  );
}
