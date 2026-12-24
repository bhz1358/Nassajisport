import Link from "next/link";
import { bannerSrcSet, bannerUrl, getSettings } from "@/lib/settings";

/** Wide banner between the menu and the home slider (set in the admin's settings). */
export function HomeBanner() {
  const s = getSettings();
  if (s.homeBanner?.hidden) return null;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={bannerUrl(s)} srcSet={bannerSrcSet(s)} sizes="(max-width: 1280px) 100vw, 1240px" alt="نساجی اسپرت؛ هواداران نساجی مازندران" width={2000} height={667} fetchPriority="high" />;
  const link = s.homeBanner?.link;
  return (
    <div className="home-banner">
      {link ? (
        <Link href={link} target={link.startsWith("http") ? "_blank" : undefined} rel={link.startsWith("http") ? "noopener" : undefined}>
          {img}
        </Link>
      ) : (
        img
      )}
    </div>
  );
}
