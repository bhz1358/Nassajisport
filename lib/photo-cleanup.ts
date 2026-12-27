// Once, after an update: news made from the channel before December 27, 2026 could hold the same
// photo two or three times (the post had been edited before the site read it). The extra copies are
// taken out of the text; the files stay, and what was removed is kept in data/photo-cleanup.json.

import { getAllPosts, savePosts } from "./content";
import { resolveUpload } from "./media";
import { dropPhotos, photosIn, repeated } from "./same-photo.ts";
import { readStore, writeStore } from "./store";
import { getPostTranslations, savePostText, sourceHash } from "./translations.ts";
import { OTHER_LANGS } from "./i18n/config.ts";

export type PhotoCleanup = { doneAt?: string; posts: { id: number; title: string; removed: string[] }[] };
export const photoCleanup = () => readStore<PhotoCleanup>("photo-cleanup", () => ({ posts: [] }));

let running = false;

export async function cleanRepeatedPhotos() {
  if (running || photoCleanup().doneAt) return;
  running = true;
  try {
    for (const { id } of getAllPosts().filter((p) => p.createdBy === "telegram")) {
      const post = getAllPosts().find((p) => p.id === id);
      if (!post) continue;
      const inText = photosIn(post.content);
      if (!inText.length) continue;
      const all = post.featuredImage ? [post.featuredImage, ...inText] : inText;
      const shift = all.length - inText.length;
      const extra = await repeated(all, resolveUpload);
      const removed = inText.filter((_, i) => extra.has(i + shift));
      // Saved in the panel while the photos were being compared: left for the next round.
      const now = getAllPosts().find((p) => p.id === id);
      if (!removed.length) continue;
      if (now?.content !== post.content || now.featuredImage !== post.featuredImage) return;
      const next = { ...now, content: dropPhotos(now.content, (_, i) => extra.has(i + shift)) };
      savePosts(getAllPosts().map((p) => (p.id === id ? next : p)));
      // The translations hold the same photos; they stay valid for the cleaned text.
      for (const lang of OTHER_LANGS) {
        const t = getPostTranslations()[id]?.[lang];
        if (!t || photosIn(t.content).join() !== inText.join()) continue;
        savePostText(id, lang, { ...t, content: dropPhotos(t.content, (_, i) => extra.has(i + shift)), src: t.src === sourceHash(now) ? sourceHash(next) : t.src });
      }
      const log = photoCleanup();
      writeStore("photo-cleanup", { ...log, posts: [...log.posts, { id, title: post.title, removed }] });
    }
    writeStore("photo-cleanup", { ...photoCleanup(), doneAt: new Date().toISOString() });
  } finally {
    running = false;
  }
}
