import { isDoor } from "@/lib/admin-door";
import { captchaResponse } from "@/lib/captcha-response";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  return isDoor((await params).key) ? captchaResponse() : new Response("Not found", { status: 404 });
}
