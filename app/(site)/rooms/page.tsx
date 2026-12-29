import type { Metadata } from "next";
import Link from "@/lib/i18n/client";
import { getTr } from "@/lib/i18n/server";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { shareMeta } from "@/lib/seo-site";
import { canHost, hostState, limitOf, openRooms, roomCounts, voiceOn } from "@/lib/voice";
import { MAX_SPEAKERS, VOICE_NAME } from "@/lib/voice-rules";
import { FanAvatar } from "../predict/ui";
import { Bars, ToolIcon } from "./art";
import { AskHost, LobbyRefresh, OpenRoom } from "./lobby";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("{0}؛ اتاق صوتی هواداران نساجی", tr(VOICE_NAME));
  const description = tr("با هواداران دیگر نساجی زنده حرف بزنید یا فقط گوش بدهید؛ در سایت و اپلیکیشن نساجی اسپرت.");
  return { title, description, alternates: tr.alt("/rooms/"), ...shareMeta({ tr, title, description, url: "/rooms/" }), ...(voiceOn() ? {} : { robots: { index: false } }) };
}
export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const tr = await getTr();
  const fan = await currentFan();
  const ready = !!fan && isRegistered(fan);
  const on = voiceOn();
  const asking = on && ready ? hostState(fan.id) : undefined;
  const rooms = on ? openRooms() : [];
  const counts = on ? await roomCounts() : {};
  const fans = new Map(getFans().map((f) => [f.id, f]));
  return (
    <div className="quiz">
      <section className="panel">
        <header className="cafe-head">
          <span className="cafe-cup" aria-hidden="true"><i /><i /><i /><svg viewBox="0 9 24 13" width="58"><path d="M3 10h14.5v1.2h1.3a3.7 3.7 0 0 1 0 7.4h-2A6.5 6.5 0 0 1 11 21.5H9.5A6.5 6.5 0 0 1 3 15zM17.5 13.3v2.2q0 .5-.1 1h1.4a1.6 1.6 0 0 0 0-3.2z" fill="currentColor" fillRule="evenodd" /></svg></span>
          <div>
            <h1>{tr(VOICE_NAME)}</h1>
            <p>{tr("اتاق صوتی هواداران نساجی: وارد اتاق شوید، گوش بدهید و اگر حرفی دارید دست بلند کنید.")}</p>
          </div>
        </header>
        {!on ? (
          <p className="muted">{tr("اتاق‌های صوتی فعلاً بسته است.")}</p>
        ) : (
          <>
            {rooms.length ? (
              <ul className="vrooms">
                {rooms.map((r) => {
                  const host = fans.get(r.host);
                  return (
                    <li key={r.id}>
                      <span className="vroom-pic is-talking"><FanAvatar name={host?.name ?? "؟"} src={host?.avatar} size={60} /><i><Bars /></i></span>
                      <div>
                        <span className="vlive-tag">{tr("زنده")}</span>
                        {r.key && <span className="vlock-tag"><ToolIcon name="lock" size={14} /> {tr("فقط با دعوت")}</span>}
                        <h2>{r.title}</h2>
                        {r.about && <p className="vabout-short">{r.about}</p>}
                        <p>{tr("مدیر: {0}", tr.fan(host?.name ?? "؟"))} · {tr("{0} نفر در اتاق", tr.num(counts[r.id] ?? 0))}</p>
                      </div>
                      <Link href={`/rooms/${r.id}/`} className="btn btn-gold">{tr("ورود به اتاق")}</Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="vempty">{tr("الان اتاقی باز نیست. وقتی اتاقی باز شود همین‌جا می‌بینید.")}</p>
            )}
            <LobbyRefresh />
            {ready && canHost(fan.id) && !rooms.some((r) => r.host === fan.id) && <OpenRoom limit={limitOf(fan.id)} />}
          </>
        )}
      </section>
      <section className="panel">
        <h2>{tr("کافه نساجی چطور کار می‌کند؟")}</h2>
        <ul className="quiz-rules">
          <li>{tr("کافه نساجی جای حرف زدن زندهٔ هواداران است؛ با صدا، بدون تصویر")}</li>
          <li>{tr("اتاق‌های مختلف با موضوع‌های مختلف باز می‌شود: تحلیل بازی، نقل‌وانتقالات، خاطره‌های سکوها و …")}</li>
          <li>{tr("ساختن اتاق با اجازهٔ مدیر سایت است؛ کسی که اتاق را می‌سازد همان‌جا مدیر اتاق است")}</li>
          <li>{tr("مدیر اتاق تعیین می‌کند همهٔ هواداران وارد شوند یا فقط کسانی که دعوتشان کرده یا لینک دعوت را به آن‌ها داده است")}</li>
        </ul>
        {asking && asking !== "host" && <AskHost state={asking} />}
        {on && !ready && <p className="vask"><Link href="/predict/login/?next=/rooms/" className="btn btn-line">{tr("ورود / ثبت‌نام رایگان")}</Link></p>}
      </section>
      <section className="panel">
        <h2>{tr("قرارهای ما")}</h2>
        <ul className="quiz-rules">
          <li>{tr("با احترام حرف بزنید؛ توهین، فحاشی و حرف‌های قومیتی یعنی خروج از اتاق")}</li>
          <li>{tr("مدیر اتاق نوبت می‌دهد، میکروفون‌ها را می‌بندد و می‌تواند کسی را بیرون کند")}</li>
          <li>{tr("هم‌زمان {0} نفر حرف می‌زنند و بقیه گوش می‌دهند؛ ظرفیت و زمان هر اتاق را مدیر سایت تعیین می‌کند", tr.num(MAX_SPEAKERS))}</li>
          <li>{tr("سایت صدا را ضبط نمی‌کند، ولی شماره تلفن و حرف خصوصی نگویید")}</li>
          <li>{tr("اگر چیز نامناسبی شنیدید، دکمهٔ «گزارش» را بزنید")}</li>
        </ul>
      </section>
    </div>
  );
}
