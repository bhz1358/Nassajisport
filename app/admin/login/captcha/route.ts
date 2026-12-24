import { getDoor } from "@/lib/admin-door";
import { captchaResponse } from "@/lib/captcha-response";

export const dynamic = "force-dynamic";

export async function GET() {
  return getDoor() ? new Response("Not found", { status: 404 }) : captchaResponse();
}
