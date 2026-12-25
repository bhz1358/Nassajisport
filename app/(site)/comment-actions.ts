"use server";

import { getTr, getRedirect, type Go } from "@/lib/i18n/server";
import { headers } from "next/headers";
import { getComments, getNews } from "@/lib/content";
import { clientIp, isSharedIp } from "@/lib/client-ip";
import { headerUrl } from "@/lib/form";
import { hashIp, MAX_COMMENT, MAX_NAME, nextCommentId, saveComments, tokenProblem, tooMany } from "@/lib/comments";

export async function submitComment(fd: FormData) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  // Only published news posts take comments (the same list the site shows).
  const post = getNews().find((p) => p.id === Number(fd.get("postId")));
  if (!post) redirect("/");
  const back = (q: string) => `${headerUrl(post.path)}?${q}#comments`;
  // A field people don't see: bots fill it in. Pretend it worked.
  if (String(fd.get("website") ?? "")) redirect(back("comment=sent"));
  const problem = tokenProblem(String(fd.get("token") ?? ""));
  if (problem) redirect(back(`comment_error=${encodeURIComponent(tr(problem))}`));
  const author = String(fd.get("author") ?? "").replace(/\s+/g, " ").trim();
  const content = String(fd.get("content") ?? "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const err = (m: string) => redirect(back(`comment_error=${encodeURIComponent(m)}`));
  if (author.length < 2 || author.length > MAX_NAME) err(tr("نام را بنویسید (۲ تا {0} حرف).", MAX_NAME));
  if (content.length < 3) err(tr("متن نظر خیلی کوتاه است."));
  if (content.length > MAX_COMMENT) err(tr("متن نظر حداکثر {0} حرف باشد.", MAX_COMMENT));
  if ((content.match(/https?:\/\/|www\./gi) ?? []).length > 2) err(tr("در نظر بیشتر از دو لینک نگذارید."));
  const ip = clientIp(await headers());
  const ipHash = hashIp(ip);
  if (!isSharedIp(ip) && tooMany(ipHash)) err(tr("چند نظر پشت سر هم فرستادید؛ چند دقیقهٔ دیگر دوباره امتحان کنید."));
  const all = getComments();
  const parentId = Number(fd.get("parent")) || undefined;
  const parent = parentId ? all.find((c) => c.id === parentId && c.postId === post.id) : undefined;
  saveComments([
    ...all,
    {
      id: nextCommentId(),
      postId: post.id,
      ...(parent ? { parent: parent.parent ?? parent.id } : {}),
      author,
      content,
      date: new Date().toISOString(),
      status: "pending",
      ipHash,
    },
  ]);
  redirect(back("comment=sent"));
}
