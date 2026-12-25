import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { getAllPosts } from "@/lib/content";
import { LANG_INFO, localPath, OTHER_LANGS } from "@/lib/i18n/config";
import { getPostTranslations, sourceHash } from "@/lib/translations";
import { Field, Flash, PageHead } from "../../../ui";
import { SubmitButton } from "../../../ui-client";
import { removeTranslation, saveTranslation, translateAgain } from "../actions";

export const metadata: Metadata = { title: "ویرایش ترجمه" };
export const dynamic = "force-dynamic";

export default async function EditTranslation({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const id = Number((await params).id);
  const post = getAllPosts().find((p) => p.id === id);
  if (!post) notFound();
  const mine = getPostTranslations()[id] ?? {};
  const src = sourceHash(post);
  return (
    <>
      <PageHead title={post.title} back="/admin/translations/">
        <Link className="a-btn" href={`/admin/posts/${id}/`}>ویرایش خبر فارسی</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      {OTHER_LANGS.map((l) => {
        const t = mine[l];
        const text = { dir: LANG_INFO[l].dir, lang: l };
        return (
          <section key={l} id={l} className="a-card">
            <h2>{l === "en" ? "انگلیسی" : "عربی"}</h2>
            {!t && <p className="a-hint">این خبر هنوز ترجمه نشده است. می‌توانید خودتان بنویسید یا به سرویس ترجمه بسپارید.</p>}
            {t && t.src !== src && <p className="a-flash is-error">متن فارسی بعد از این ترجمه عوض شده است؛ ترجمه را بررسی کنید.</p>}
            <form action={saveTranslation} className="a-form" key={t?.at}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="lang" value={l} />
              <Field label="عنوان" wide><input name="title" defaultValue={t?.title} required {...text} /></Field>
              <Field label="خلاصه" wide><textarea name="excerpt" rows={3} defaultValue={t?.excerpt} {...text} /></Field>
              <Field label="متن (HTML)" hint="برچسب‌های داخل < > عکس‌ها و لینک‌ها هستند؛ به آن‌ها دست نزنید." wide>
                <textarea name="content" rows={16} defaultValue={t?.content ?? post.content} {...text} />
              </Field>
              <div className="a-row">
                <SubmitButton>ذخیرهٔ ترجمه</SubmitButton>
                {t && <a className="a-btn" href={localPath(l, post.path)} target="_blank">دیدن در سایت ↗</a>}
              </div>
            </form>
            <div className="a-row">
              {[translateAgain, ...(t ? [removeTranslation] : [])].map((action, i) => (
                <form key={i} action={action}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="lang" value={l} />
                  <SubmitButton>{i ? "حذف این ترجمه" : t ? "ترجمهٔ دوبارهٔ خودکار" : "ترجمهٔ خودکار"}</SubmitButton>
                </form>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
