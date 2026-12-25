"use client";

import { useEffect, useRef, useState } from "react";
import type { Jodit as Editor } from "jodit/types/jodit";
import { fixInlineColors, keptHighlight, readableTextColor, textOnBackground } from "@/lib/content-colors";
import { embedUrl } from "@/lib/embed-url";

const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm";
const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * Sends one picture or video to the server; returns where it was saved. Videos (any size) go as
 * the raw request body to their own address, with progress (0–100) reported along the way.
 */
async function uploadMedia(file: File, progress?: (pct: number) => void): Promise<{ url: string; kind: "image" | "video" }> {
  if (/^video\//.test(file.type) || /\.(mp4|webm)$/i.test(file.name)) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/admin/upload/video/");
      xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      xhr.upload.onprogress = (e) => e.lengthComputable && progress?.(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let data: { url?: string; error?: string } = {};
        try {
          data = JSON.parse(xhr.responseText);
        } catch {
          /* not JSON: an error page */
        }
        if (xhr.status === 200 && data.url) resolve({ url: data.url, kind: "video" });
        else if (xhr.status === 413) reject(new Error(`«${file.name}» برای سرور بزرگ است (تنظیم nginx؛ یک بار deploy/update.sh را اجرا کنید).`));
        else reject(new Error(data.error || `بارگذاری «${file.name}» انجام نشد.`));
      };
      xhr.onerror = () => reject(new Error(`ارتباط هنگام بارگذاری «${file.name}» قطع شد.`));
      xhr.send(file);
    });
  }
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/admin/upload/", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.error || `بارگذاری «${file.name}» انجام نشد.`);
  return data;
}

/** Font names styled in app/editor-fonts.css. The `ed-` in each tells them from fonts old WordPress text carries, which the site ignores. */
const FONTS: Record<string, string> = {
  "": "شبنم (پیش‌فرض)",
  "Vazirmatn, ed-site, Tahoma, sans-serif": "وزیرمتن",
  "ed-sahel, Vazirmatn, Tahoma, sans-serif": "ساحل",
  "ed-samim, Vazirmatn, Tahoma, sans-serif": "صمیم",
  "ed-parastoo, Vazirmatn, Tahoma, sans-serif": "پرستو",
  "ed-gandom, Vazirmatn, Tahoma, sans-serif": "گندم",
  "ed-lalezar, Vazirmatn, Tahoma, sans-serif": "لاله‌زار (تیتر)",
  "ed-markazi, Vazirmatn, Tahoma, sans-serif": "مرکزی",
  "ed-naskh, Vazirmatn, Tahoma, sans-serif": "نسخ",
  "ed-nastaliq, Vazirmatn, Tahoma, sans-serif": "نستعلیق",
  "Tahoma, ed-site, Vazirmatn, sans-serif": "تاهوما",
};
/** Sizes set in app/editor-fonts.css, relative to the text around. */
const SIZES: Record<string, string> = {
  "var(--ed-size-1)": "خیلی ریز",
  "var(--ed-size-2)": "ریز",
  "": "معمولی",
  "var(--ed-size-4)": "کمی بزرگ",
  "var(--ed-size-5)": "بزرگ",
  "var(--ed-size-6)": "خیلی بزرگ",
  "var(--ed-size-7)": "درشت",
};
const BLOCKS = { p: "متن معمولی", h2: "تیتر ۲", h3: "تیتر ۳", h4: "تیتر ۴", blockquote: "نقل‌قول", pre: "متن ثابت" };
const TEXT_COLORS = [
  "#e5383b", "#c2185b", "#e8710a", "#c99700", "#2e9e4f",
  "#0f9d94", "#2f7de1", "#5b6ee1", "#9357d6", "#a9683c",
];
const HIGHLIGHTS = [
  "#ffe066", "#ffc078", "#ff9fb2", "#b5e48c", "#8be0d4",
  "#93c9ff", "#cda4f4", "#c8102e", "#1f7a3d", "#1d4ed8",
];
const SYMBOLS = [..."«»…–—•◆★☆✓✗←→↑↓©®™°٪×÷±½¼⚽🏆🥅🟨🟥🔴🔵⚪🎉🔥👏💪❤📢📅📍🎙🎥📸👇👈"];

/** Persian for what the editor's own language file leaves in English or words poorly. */
const WORDS: Record<string, string> = {
  Bold: "پررنگ",
  Italic: "کج",
  Underline: "زیرخط",
  "Strike through": "خط‌خورده",
  subscript: "پایین‌نویس",
  superscript: "بالانویس",
  "Align Right": "راست‌چین",
  "Align Center": "وسط‌چین",
  "Align Left": "چپ‌چین",
  "Align Justify": "هم‌تراز از دو طرف",
  "Insert Unordered List": "فهرست نقطه‌ای",
  "Insert Ordered List": "فهرست شماره‌دار",
  "Type something": "متن خبر را اینجا بنویسید",
  Undo: "واگرد",
  Redo: "انجام دوباره",
  "Decrease Indent": "تورفتگی کمتر",
  "Increase Indent": "تورفتگی بیشتر",
  "Line height": "فاصلهٔ خط‌ها",
  "Paint format": "کپی قالب‌بندی",
  "Clear Formatting": "پاک کردن قالب‌بندی",
  "Fill color or set the text color": "رنگ نوشته و پس‌زمینه",
  Background: "پس‌زمینه",
  Text: "رنگ نوشته",
  "Insert youtube/vimeo video": "ویدیو از آپارات یا یوتیوب",
  "Insert Image": "عکس از آدرس",
  "Insert format block": "نوع پاراگراف",
  "Font family": "فونت",
  "Font size": "اندازهٔ نوشته",
  "Change mode": "کد HTML",
  "Open in fullsize": "تمام‌صفحه",
  "Insert Horizontal Line": "خط جداکننده",
  "Insert table": "جدول",
  "Insert link": "لینک",
  "Insert Special Character": "نماد و شکلک",
  "Select all": "انتخاب همه",
  Preview: "پیش‌نمایش",
  Print: "چاپ",
  Find: "جستجو و جایگزینی",
  Search: "جستجو و جایگزینی",
  Spellcheck: "غلط‌یاب مرورگر",
  "Words: %d": "کلمه: %d",
  "Chars: %d": "نویسه: %d",
  "Embed code": "کد نمایش ویدیو",
  Insert: "گذاشتن",
};

/** Keeps colours as the site shows them: text readable in both themes, and readable on its highlight. Returns whether a pick was refused. */
function tidyColors(root: HTMLElement): boolean {
  let refused = false;
  root.querySelectorAll<HTMLElement>("[style*='color']").forEach((el) => {
    const set = (prop: "color" | "background-color", v: string | undefined) => {
      if (v) el.style.setProperty(prop, v);
      else el.style.removeProperty(prop);
      if (!el.getAttribute("style")) el.removeAttribute("style");
    };
    let bg = el.style.backgroundColor;
    if (bg && bg !== "transparent" && !keptHighlight(bg)) {
      set("background-color", (bg = ""));
      refused = true;
    }
    const color = el.style.color;
    const readable = color ? readableTextColor(color) : undefined;
    if (bg && !readable) {
      const outer = el.parentElement?.closest<HTMLElement>("[style*='color']");
      const want = textOnBackground(bg) ?? "";
      const inherited = !color && outer && root.contains(outer) && !outer.style.backgroundColor ? readableTextColor(outer.style.color) : undefined;
      if (color !== want) set("color", inherited ?? want);
    } else if (color && !readable) {
      set("color", undefined);
      // The text colour of a highlight just taken off goes quietly.
      if (!["rgb(26, 26, 26)", "rgb(255, 255, 255)"].includes(color)) refused = true;
    } else if (readable && readable !== color) set("color", readable);
  });
  return refused;
}

const COLOR_NOTE = "سیاه، سفید، خاکستری و رنگ‌های خیلی کم‌رنگ را خود سایت بر اساس حالت روشن یا تیره انتخاب می‌کند؛ رنگ دیگری بردارید.";

/**
 * The news editor (Jodit, from this site's own files) with the site's text styles inside; the HTML
 * travels in a hidden input named `name`. Pictures and videos go straight into the text: the 📷
 * button, pasting a picture, or dropping files where they should appear.
 */
export function RichEditor({ name, defaultValue }: { name: string; defaultValue: string }) {
  // The text goes back untouched unless something was edited here.
  const [saved, setSaved] = useState(defaultValue);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const editor = useRef<Editor | null>(null);
  // Where the cursor was, so files land there after the file dialog and the upload.
  const caret = useRef<Range | null>(null);

  useEffect(() => {
    let gone = false;
    void import("jodit/es2018/jodit.min.js").then((mod) => {
      if (gone || !area.current) return;
      const Jodit = ((mod as { Jodit?: typeof Editor }).Jodit ?? (mod as { default?: { Jodit?: typeof Editor } }).default?.Jodit ?? (window as unknown as { Jodit: typeof Editor }).Jodit) as typeof Editor;
      const styled = (rule: "font-family" | "font-size", list: Record<string, string>) => ({
        list,
        // Shows the name, not only an icon.
        component: "select",
        // What the cursor is in, from the styles the editor itself sets.
        value: (j: Editor) => {
          let el: Node | null = j.s.current();
          for (; el && el !== j.editor; el = el.parentNode) {
            const v = el instanceof HTMLElement ? el.style.getPropertyValue(rule).replace(/["']/g, "") : "";
            if (v && v in list) return v;
          }
          return "";
        },
        textTemplate: (_j: Editor, v: string) => list[v] ?? list[""],
        childTemplate: (_j: Editor, key: string, label: string) => `<span style="${rule === "font-family" ? `font-family: ${key || "Shabnam"}` : `font-size: ${key || "1em"}`}">${label}</span>`,
        isChildActive: (_j: Editor, b: { state: { value?: unknown }; control: { args?: unknown[] } }) => b.state.value === b.control.args?.[0],
      });
      const direction = (dir: "rtl" | "ltr") => ({
        name: `dir-${dir}`,
        tooltip: dir === "ltr" ? "جهت چپ به راست (متن انگلیسی)" : "جهت راست به چپ",
        text: dir === "ltr" ? "→¶" : "¶←",
        exec: (j: Editor) => {
          const range = j.s.range;
          const inner = [...j.editor.querySelectorAll<HTMLElement>("p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, td, th, div")];
          inner.filter((b) => range.intersectsNode(b) && !inner.some((x) => x !== b && b.contains(x))).forEach((b) => (dir === "ltr" ? b.setAttribute("dir", "ltr") : b.removeAttribute("dir")));
          j.synchronizeValues();
        },
      });
      const files = {
        name: "media",
        tooltip: "افزودن عکس یا ویدیو از کامپیوتر/گوشی (یا عکس را در متن بچسبانید یا بکشید)",
        text: "📷 عکس / ویدیو",
        exec: (j: Editor) => {
          caret.current = j.s.range.cloneRange();
          picker.current?.click();
        },
      };
      const buttons = [
        "undo", "redo", "|", "paragraph", "font", "fontsize", "|", "bold", "italic", "underline", "strikethrough", "superscript", "subscript", "|",
        "brush", "copyformat", "eraser", "|", "right", "center", "left", "justify", "|", "ul", "ol", "indent", "outdent", "lineHeight", direction("rtl"), direction("ltr"), "|",
        files, "link", "image", "video", "table", "hr", "symbols", "|", "find", "selectall", "spellcheck", "preview", "print", "|", "source", "fullsize",
      ];
      const options = {
        language: "fa",
        direction: "rtl",
        i18n: { fa: WORDS },
        theme: "default",
        editorClassName: "prose",
        minHeight: 420,
        toolbarStickyOffset: 0,
        toolbarAdaptive: false,
        buttons,
        controls: {
          font: styled("font-family", FONTS),
          fontsize: styled("font-size", SIZES),
          paragraph: { list: BLOCKS, component: "select" },
          lineHeight: { list: [1.5, 1.8, 2.15, 2.6, 3] },
        },
        observer: { timeout: 300 },
        colors: { greyscale: [], text: TEXT_COLORS, highlight: HIGHLIGHTS },
        colorPickerDefaultTab: "color",
        specialCharacters: SYMBOLS,
        // Nothing is fetched from other sites: they are often unreachable, and the site doesn't allow it.
        sourceEditor: "area",
        beautifyHTML: false,
        disablePlugins: ["ai-assistant", "speech-recognize", "about", "powered-by-jodit", "add-new-line", "xpath", "file", "class-span"],
        showXPathInStatusbar: false,
        askBeforePasteHTML: false,
        askBeforePasteFromWord: false,
        defaultActionOnPasteFromWord: "insert_clear_html",
        // Old posts keep their markup; the server removes what is unsafe when the post is saved.
        cleanHTML: { denyTags: "script", removeEmptyElements: false, fillEmptyParagraph: false, replaceOldTags: false, replaceNBSP: false, sandboxIframesInContent: false, convertUnsafeEmbeds: false },
        video: {
          parseUrlToVideoEmbed: (url: string) => {
            if (/\.(mp4|webm)(\?.*)?$/i.test(url)) return `<video src="${escapeAttr(url)}" controls playsinline preload="metadata"></video>`;
            const src = embedUrl(url);
            if (!src) setError("آدرس صفحهٔ ویدیو در آپارات، یوتیوب یا ویمئو را بچسبانید.");
            return src ? `<iframe src="${escapeAttr(src)}" allowfullscreen loading="lazy"></iframe>` : "";
          },
        },
        image: { editSrc: true, useImageEditor: false, openOnDblClick: true },
        link: { noFollowCheckbox: true, openInNewTabCheckbox: true },
      };
      const start = fixInlineColors(defaultValue);
      area.current.value = start;
      const j = Jodit.make(area.current, options as never);
      editor.current = j;
      let last = j.value;
      j.e.on("change", () => {
        if (j.value === last) return;
        // While HTML is typed by hand it is left alone.
        if (j.getMode() !== 2) {
          const refused = tidyColors(j.editor);
          setError(refused ? COLOR_NOTE : null);
          if (refused) j.synchronizeValues();
        }
        last = j.value;
        setSaved(last);
      });
      setReady(true);
    });
    return () => {
      gone = true;
      editor.current?.destruct();
      editor.current = null;
    };
    // The editor owns the text from here on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Puts a picture or video in its own block after the paragraph the cursor is in, then an empty paragraph to keep typing in. */
  const placeMedia = (markup: string) => {
    const j = editor.current;
    if (!j) return;
    const root = j.editor;
    let block: Node | null = caret.current && root.contains(caret.current.startContainer) ? caret.current.startContainer : root.lastChild;
    while (block && block !== root && block.parentNode !== root) block = block.parentNode;
    if (block === root) block = root.childNodes[caret.current?.startOffset ?? 0] ?? root.lastChild;
    const tpl = document.createElement("template");
    tpl.innerHTML = markup;
    const media = tpl.content.firstElementChild!;
    const after = document.createElement("p");
    after.appendChild(document.createElement("br"));
    const empty = block instanceof HTMLElement && !block.textContent?.trim() && !block.querySelector("img, video, iframe") && !block.matches("img, video, iframe, hr");
    if (block && empty) root.replaceChild(media, block);
    else root.insertBefore(media, block?.nextSibling ?? null);
    media.after(after);
    j.s.setCursorIn(after);
    caret.current = j.s.range.cloneRange();
    j.synchronizeValues();
  };

  const insertFiles = async (picked: File[]) => {
    const list = picked.filter((f) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|mp4|webm)$/i.test(f.name));
    if (!list.length) return;
    let failed: string | null = null;
    for (let i = 0; i < list.length; i++) {
      const label = list.length > 1 ? `در حال بارگذاری ${(i + 1).toLocaleString("fa-IR")} از ${list.length.toLocaleString("fa-IR")}` : "در حال بارگذاری";
      setBusy(`${label}…`);
      try {
        const { url, kind } = await uploadMedia(list[i], (pct) => setBusy(`${label}… ${pct.toLocaleString("fa-IR")}٪`));
        placeMedia(kind === "video" ? `<video src="${escapeAttr(url)}" controls playsinline preload="metadata"></video>` : `<p><img src="${escapeAttr(url)}" alt=""></p>`);
      } catch (e) {
        failed = (e as Error).message;
      }
    }
    setBusy(null);
    setError(failed);
  };

  const takeFiles = (e: React.ClipboardEvent | React.DragEvent, data: DataTransfer) => {
    const j = editor.current;
    // Text copied from Word also carries a picture of itself: that is text.
    if (!j || !data.files.length || data.getData("text/html") || data.getData("text/plain")) return;
    e.preventDefault();
    e.stopPropagation();
    const at = "clientX" in e ? document.caretRangeFromPoint?.(e.clientX, e.clientY) : null;
    caret.current = at ?? j.s.range.cloneRange();
    void insertFiles([...data.files]);
  };

  return (
    <div className="editor" onPasteCapture={(e) => takeFiles(e, e.clipboardData)} onDropCapture={(e) => takeFiles(e, e.dataTransfer)}>
      {(busy || error) && (
        <p className={`editor-status ${!busy && error ? "is-error" : ""}`} role="status">
          {busy ?? error}
        </p>
      )}
      {!ready && <p className="editor-status">ویرایشگر در حال باز شدن است…</p>}
      <textarea ref={area} aria-label="متن" defaultValue={defaultValue} hidden />
      <input
        ref={picker}
        type="file"
        accept={MEDIA_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          e.target.value = "";
          void insertFiles(picked);
        }}
      />
      <input type="hidden" name={name} value={saved} />
    </div>
  );
}
