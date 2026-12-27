import type { Metadata } from "next";
import { getTr } from "@/lib/i18n/server";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { fanShot, penaltyRound } from "@/lib/penalty";
import { penaltyStats } from "@/lib/penalty-rules";
import { shareMeta } from "@/lib/seo-site";
import { FanAvatar } from "../predict/ui";
import { PenaltyGame } from "./Game";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("بازی پنالتی");
  const description = tr("یک ضربه، یک فرصت: پنالتی خود را به دروازه بزنید و ببینید چند درصد هواداران نساجی گل زده‌اند.");
  return { title, description, alternates: tr.alt("/penalty/"), ...shareMeta({ tr, title, description, url: "/penalty/" }) };
}
export const dynamic = "force-dynamic";

export default async function PenaltyPage() {
  const tr = await getTr();
  const fan = await currentFan();
  const ready = !!fan && isRegistered(fan);
  const { shots, off } = penaltyRound();
  const mine = ready ? fanShot(fan.id) : undefined;
  const byId = new Map(getFans().map((f) => [f.id, f]));
  const scorers = shots.filter((s) => s.result === "goal").map((s) => byId.get(s.fanId)).filter((f) => f && !f.blocked).slice(0, 12);
  const login = !fan
    ? { href: "/predict/login/?next=/penalty/", label: tr("ورود / ثبت‌نام رایگان"), text: tr("برای زدن ضربه وارد حساب هواداری شوید؛ ثبت‌نام رایگان است.") }
    : !ready
      ? { href: "/predict/me/?welcome=1&next=%2Fpenalty%2F", label: tr("تکمیل ثبت‌نام"), text: tr("اول ثبت‌نام خود را کامل کنید.") }
      : undefined;
  return (
    <div className="quiz">
      <section className="panel">
        <h1>{tr("بازی پنالتی")}</h1>
        <p className="pen-intro">{tr("هر هوادار فقط یک بار می‌تواند بزند. ضربهٔ بلند سخت‌تر مهار می‌شود، ولی شاید از بالای دروازه برود.")}</p>
        {off && !mine ? (
          <p className="muted">{tr("بازی پنالتی فعلاً بسته است.")}</p>
        ) : (
          <PenaltyGame first={mine && { zone: mine.zone, keeper: mine.keeper, result: mine.result }} stats={penaltyStats(shots)} login={login} />
        )}
      </section>
      {scorers.length > 0 && (
        <section className="panel">
          <h2>{tr("آخرین گل‌زن‌ها")}</h2>
          <ul className="pen-scorers">
            {scorers.map((f) => (
              <li key={f!.id}><FanAvatar name={f!.name} src={f!.avatar} size={32} /> {tr.fan(f!.name)}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
