import { getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "@/lib/i18n/client";
import { getAllPosts, getPostsInCategory } from "@/lib/content";
import { FAN_CATEGORY, getFanReports, sendProblem } from "@/lib/fan-reports";
import { currentFan, isRegistered } from "@/lib/fans";
import { NewsCard } from "../components";
import { ReporterForm } from "./form";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return {
  title: tr("خبرنگار هوادار"),
  description: tr("عکس، ویدیو و گزارش خود از ورزشگاه را برای نساجی اسپرت بفرستید؛ بهترین‌ها با نام خودتان منتشر می‌شود."),
  alternates: tr.alt("/fan-reporter/"),
};
}

const STATUS = { pending: "⏳ در انتظار بررسی", published: "✅ منتشر شد", rejected: "✖️ منتشر نشد" } as const;

export default async function FanReporter() {
  const tr = await getTr();
  const fan = await currentFan();
  const reports = getFanReports();
  const mine = fan ? reports.filter((r) => r.fanId === fan.id).slice(0, 10) : [];
  const postIds = new Set(reports.filter((r) => r.postId).map((r) => r.postId));
  const posts = getAllPosts().filter((p) => postIds.has(p.id) && p.status !== "draft");
  const published = tr.posts(getPostsInCategory(FAN_CATEGORY.slug));
  const byId = new Map(posts.map((p) => [p.id, p]));
  const problem = fan && sendProblem(fan.id);

  return (
    <div className="fan-reporter">
      <section className="panel fan-reporter-intro">
        <h1>{tr("📸 خبرنگار هوادار")}</h1>
        <p>{tr.rich("از ورزشگاه عکس، ویدیو یا گزارش کوتاه بفرستید. تحریریه بهترین‌ها را بعد از بررسی و ویرایش، {0} در سایت منتشر می‌کند.", <b>{tr("با نام شما")}</b>)}</p>
        <ul className="fan-reporter-rules">
          <li>{tr.rich("تا {0} عکس و یک ویدیو (حداکثر {1} مگابایت)", tr.num(6), tr.num(30))}</li>
          <li>{tr("فقط عکس و ویدیویی که خودتان گرفته‌اید")}</li>
          <li>{tr("بدون توهین، شعار نامناسب یا تصویر خصوصی دیگران")}</li>
        </ul>
      </section>

      <section className="panel">
        {!fan ? (
          <div className="fan-reporter-login">
            <p>{tr("برای فرستادن گزارش، با حساب هواداری (همان حساب مسابقهٔ پیش‌بینی) وارد شوید. ثبت‌نام رایگان است.")}</p>
            <Link className="btn btn-primary" href="/predict/login/?next=/fan-reporter/">{tr("ورود / ثبت‌نام رایگان")}</Link>
          </div>
        ) : !isRegistered(fan) ? (
          <div className="fan-reporter-login">
            <p>{tr("اول ثبت‌نام خود را کامل کنید (نام و نام خانوادگی).")}</p>
            <Link className="btn btn-primary" href="/predict/me/?next=/fan-reporter/">{tr("تکمیل ثبت‌نام")}</Link>
          </div>
        ) : problem ? (
          <p className="fan-reporter-wait">{tr(problem)}</p>
        ) : (
          <ReporterForm name={fan.name} />
        )}
      </section>

      {mine.length > 0 && (
        <section className="panel">
          <h2>{tr("گزارش‌های من")}</h2>
          <ul className="fan-reporter-mine">
            {mine.map((r) => {
              const post = r.postId ? byId.get(r.postId) : undefined;
              return (
                <li key={r.id}>
                  <div>
                    <strong>{r.title}</strong>
                    <span className="muted">{tr.date(r.at)}</span>
                  </div>
                  <span className={`fr-status fr-${r.status}`}>{tr(STATUS[r.status])}</span>
                  {post && <Link href={post.path}>{tr("دیدن خبر")}</Link>}
                  {r.status === "rejected" && r.note && <p className="muted">{tr.rich("علت: {0}", r.note)}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {published.length > 0 && (
        <section className="panel">
          <h2>{tr("گزارش‌های منتشرشدهٔ هواداران")}</h2>
          <div className="fan-reporter-posts">
            {published.slice(0, 12).map((p) => (
              <NewsCard key={p.id} post={p} withImage />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
