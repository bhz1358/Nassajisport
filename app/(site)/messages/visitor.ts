import { cookies } from "next/headers";
import { currentFan } from "@/lib/fans";

export const LIKE_COOKIE = "ns_like";

/** Who this visitor is for the likes: their account and their browser. */
export async function visitorIds(): Promise<string[]> {
  const fan = await currentFan();
  return [fan?.id, (await cookies()).get(LIKE_COOKIE)?.value].filter((x): x is string => !!x);
}
