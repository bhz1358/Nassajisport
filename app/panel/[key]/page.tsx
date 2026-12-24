import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginForm } from "../../admin/LoginForm";
import "../../admin/admin.css";
import { isDoor } from "@/lib/admin-door";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return isDoor((await params).key) ? { title: "ورود", robots: { index: false, follow: false } } : {};
}

/** The panel's sign-in page at the address chosen in the panel; any other name doesn't exist. */
export default async function DoorPage({ params, searchParams }: Props) {
  const { key } = await params;
  if (!isDoor(key)) notFound();
  if (await currentUser()) redirect("/admin/");
  return (
    <div className="admin-root">
      <LoginForm searchParams={searchParams} door={key} />
    </div>
  );
}
