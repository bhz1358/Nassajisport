import { countImpression, isVideoFile, isRunning, getAds, type AdSlotId } from "@/lib/ads";
import { AdRotator, type ShownAd } from "./ad-rotator";

/**
 * The running ads of a slot, or nothing when it is empty. With several, they take turns every
 * 10 seconds, starting from a random one (so each gets the first look on some visits).
 */
export function AdSlot({ slot, className = "" }: { slot: AdSlotId; className?: string }) {
  const running = getAds().filter((a) => a.slot === slot && isRunning(a));
  if (!running.length) return null;
  const start = Math.floor(Math.random() * running.length);
  countImpression(running[start].id);
  const ads: ShownAd[] = running.map((a) => ({
    id: a.id,
    title: a.title,
    image: a.image,
    mobileImage: a.mobileImage,
    tel: a.url.startsWith("tel:") ? a.url : undefined,
    video: isVideoFile(a.image) || isVideoFile(a.mobileImage),
  }));
  return <AdRotator ads={ads} start={start} slot={slot} className={className} />;
}
