import { captchaResponse } from "@/lib/captcha-response";
import { smsUsable } from "@/lib/sms-login";

export const dynamic = "force-dynamic";
/** The picture asked for before a text message is sent (each one costs the site money). */
export const GET = () => (smsUsable() ? captchaResponse() : new Response("Not found", { status: 404 }));
