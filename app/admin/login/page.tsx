import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LoginForm } from "../LoginForm";
import { getDoor } from "@/lib/admin-door";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  if (await currentUser()) redirect("/admin/");
  if (getDoor()) notFound(); // the sign-in page has its own address (lib/admin-door.ts)
  return <LoginForm searchParams={searchParams} />;
}
