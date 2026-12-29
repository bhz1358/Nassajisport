import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/lib/i18n/client";
import { getTr } from "@/lib/i18n/server";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { shareMeta } from "@/lib/seo-site";
import { getPanelUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { getVoice, roomCounts, voiceOn } from "@/lib/voice";
import { mayEnter, roleIn, VOICE_NAME } from "@/lib/voice-rules";
import { RoomView } from "./Room";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string | string[] }> };
const find = async ({ params }: Props) => {
  const { id } = await params;
  return getVoice().rooms.find((r) => r.id === id);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const tr = await getTr();
  const r = await find(props);
  if (!r) return { robots: { index: false } };
  const title = tr("{0} | {1}", r.title, tr(VOICE_NAME));
  const description = r.about ?? tr("با هواداران دیگر نساجی زنده حرف بزنید یا فقط گوش بدهید؛ در سایت و اپلیکیشن نساجی اسپرت.");
  // A room lives for some hours: not for search engines, but its link is shared in Telegram.
  return { title, description, robots: { index: false }, ...shareMeta({ tr, title, description, url: `/rooms/${r.id}/` }) };
}
export const dynamic = "force-dynamic";

export default async function RoomPage(props: Props) {
  const tr = await getTr();
  const r = await find(props);
  if (!r) notFound();
  const fan = await currentFan();
  const ready = !!fan && isRegistered(fan);
  const { k } = await props.searchParams;
  const key = typeof k === "string" ? k : undefined;
  // The invitation in the link must survive signing in.
  const next = encodeURIComponent(`/rooms/${r.id}/${key ? `?k=${encodeURIComponent(key)}` : ""}`);
  const host = getFans().find((f) => f.id === r.host);
  const login = !fan
    ? { href: `/predict/login/?next=${next}`, label: tr("ورود / ثبت‌نام رایگان"), text: tr("برای ورود به اتاق وارد حساب هواداری شوید؛ ثبت‌نام رایگان است.") }
    : !ready
      ? { href: `/predict/me/?welcome=1&next=${next}`, label: tr("تکمیل ثبت‌نام"), text: tr("اول ثبت‌نام خود را کامل کنید.") }
      : undefined;
  const mine = !!fan && roleIn(r, fan.id) === "host";
  const user = await getPanelUser();
  // The same rule as app/go/voice: others only share the link.
  const admin = !!user && can(user.role, "users");
  const invites = admin || (mine && getVoice().hosts.includes(fan.id));
  return (
    <div className="quiz">
      <section className="panel vroom">
        <p className="vroom-back"><Link href="/rooms/">{tr.back} {tr(VOICE_NAME)}</Link></p>
        <h1>{r.title}</h1>
        {r.ended || !voiceOn() ? (
          <p className="vempty">{tr("این اتاق بسته شده است.")}</p>
        ) : (
          <RoomView id={r.id} title={r.title} about={r.about ?? ""} host={tr.fan(host?.name ?? "؟")} mine={mine} invites={invites} cleans={mine || admin} locked={!!r.key} linkKey={mine || admin ? r.key : undefined} myKey={key} shut={!!fan && !admin && !mayEnter(r, fan.id, key)} count={(await roomCounts())[r.id] ?? 0} login={login} />
        )}
      </section>
    </div>
  );
}
