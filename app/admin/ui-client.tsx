"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";

export function SubmitButton({
  children,
  className = "a-btn a-btn-primary",
  confirm: confirmText,
  name,
  value,
  pendingText = "در حال ذخیره…",
}: {
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  pendingText?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      name={name}
      value={value}
      onClick={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="a-btn a-btn-small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(text, window.location.origin).href);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked */
        }
      }}
    >
      {done ? "کپی شد" : "کپی آدرس"}
    </button>
  );
}

/** Turns a title into a URL slug; Persian letters are kept, as WordPress does. */
export function slugify(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Fills the slug field from the title until the slug is edited by hand. */
export function SlugField({ titleId, defaultValue }: { titleId: string; defaultValue: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const touched = useRef(!!defaultValue);
  useEffect(() => {
    const title = document.getElementById(titleId) as HTMLInputElement | null;
    if (!title) return;
    const onInput = () => {
      if (!touched.current && ref.current) ref.current.value = slugify(title.value);
    };
    title.addEventListener("input", onInput);
    return () => title.removeEventListener("input", onInput);
  }, [titleId]);
  return (
    <input
      ref={ref}
      name="slug"
      id="slug"
      defaultValue={defaultValue}
      dir="auto"
      onInput={() => (touched.current = true)}
      placeholder="از روی عنوان ساخته می‌شود"
    />
  );
}

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const VIDEO_ACCEPT = "video/mp4,video/webm";
const isVideoSrc = (u: string) => /\.(mp4|webm)(\?|#|$)/i.test(u);

/** Image field: shows the current image, lets you upload a new one or paste a URL. With `video`, also takes an MP4/WebM file and previews it. */
export function ImageField({ name, defaultValue, label, video = false }: { name: string; defaultValue?: string; label: string; video?: boolean }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [preview, setPreview] = useState(defaultValue ?? "");
  const [previewIsVideo, setPreviewIsVideo] = useState(isVideoSrc(defaultValue ?? ""));
  const noun = video ? "فایل" : "عکس";
  return (
    <div className="image-field">
      <span className="a-label">{label}</span>
      <div className="image-field-box">
        {preview && previewIsVideo ? (
          <video src={preview} muted loop autoPlay playsInline />
        ) : preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" />
        ) : (
          <span className="muted">بدون {noun}</span>
        )}
      </div>
      <input
        type="file"
        name={`${name}File`}
        accept={video ? `${IMAGE_ACCEPT},${VIDEO_ACCEPT}` : IMAGE_ACCEPT}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setPreview(URL.createObjectURL(f));
            setPreviewIsVideo(f.type.startsWith("video/"));
          }
        }}
      />
      <input
        name={name}
        value={url}
        dir="ltr"
        placeholder={`یا آدرس ${noun}: /uploads/...`}
        onChange={(e) => {
          setUrl(e.target.value);
          setPreview(e.target.value);
          setPreviewIsVideo(isVideoSrc(e.target.value));
        }}
      />
      {url && (
        <button
          type="button"
          className="a-link"
          onClick={() => {
            setUrl("");
            setPreview("");
          }}
        >
          حذف {noun}
        </button>
      )}
    </div>
  );
}

/** Reloads the page's data every few seconds while something runs on the server. */
export function AutoRefresh({ every = 3 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}

/** «انتخاب همه» / «هیچ‌کدام» for a list of checkboxes in a form. */
export function CheckAll({ form, name }: { form: string; name: string }) {
  const set = (on: boolean) =>
    document.querySelectorAll<HTMLInputElement>(`#${form} input[type=checkbox][name="${name}"]:not(:disabled)`).forEach((c) => (c.checked = on));
  return (
    <span className="a-checkall">
      <button type="button" className="a-link" onClick={() => set(true)}>
        انتخاب همه
      </button>
      <button type="button" className="a-link" onClick={() => set(false)}>
        هیچ‌کدام
      </button>
    </span>
  );
}
