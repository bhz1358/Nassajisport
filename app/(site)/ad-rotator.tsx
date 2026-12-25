"use client";

import { useTr } from "@/lib/i18n/client";
import { useEffect, useRef, useState } from "react";
import { AdMedia } from "./ad-media";

export type ShownAd = { id: string; title: string; image: string; mobileImage?: string; tel?: string; video: boolean };

const EVERY = 10_000;

/** One ad box; with more than one ad in the slot, the next one every 10 seconds. */
export function AdRotator({ ads, start, slot, className }: { ads: ShownAd[]; start: number; slot: number; className: string }) {
  const tr = useTr();
  const [i, setI] = useState(start);
  useEffect(() => {
    if (ads.length < 2) return;
    const t = setInterval(() => {
      // Not while the tab is in the background: the visitor would miss the ad's turn.
      if (document.visibilityState === "visible") setI((n) => (n + 1) % ads.length);
    }, EVERY);
    return () => clearInterval(t);
  }, [ads.length]);
  // A video the browser can't play hides the box (AdMedia); the next ad gets its chance.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (box.current) box.current.hidden = false;
  }, [i]);
  // The tall ads differ in height: the box keeps the tallest one's, so the page doesn't jump at every turn.
  const [tall, setTall] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (slot !== 4 || ads.length < 2 || !el) return;
    const look = () => {
      const m = el.querySelector<HTMLImageElement | HTMLVideoElement>("img, video");
      const [w, h] = m instanceof HTMLVideoElement ? [m.videoWidth, m.videoHeight] : [m?.naturalWidth ?? 0, m?.naturalHeight ?? 0];
      if (w && h) setTall((t) => Math.max(t, h / w));
    };
    look();
    el.addEventListener("load", look, true);
    el.addEventListener("loadedmetadata", look, true);
    return () => {
      el.removeEventListener("load", look, true);
      el.removeEventListener("loadedmetadata", look, true);
    };
  }, [slot, ads.length]);
  const ad = ads[i] ?? ads[0];
  return (
    <aside ref={box} className={`pbox pbox-${slot} ${ad.video ? "pbox-video" : ""} ${ad.mobileImage ? "pbox-mobile" : ""} ${className}`} aria-label={tr("تبلیغات")}>
      {/* A phone number is dialled straight away (a redirect to tel: would leave an empty tab). */}
      <a key={ad.id} {...(ad.tel ? { href: ad.tel } : { href: `/go/ad/${ad.id}/`, target: "_blank" })} rel="sponsored noopener" style={tall ? { aspectRatio: `1 / ${tall}` } : undefined}>
        {ad.video ? (
          <AdMedia image={ad.image} mobileImage={ad.mobileImage} title={ad.title} eager={slot === 1} />
        ) : (
          <picture>
            {ad.mobileImage && <source media="(max-width: 720px)" srcSet={ad.mobileImage} />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ad.image} alt={ad.title} loading={slot === 1 ? "eager" : "lazy"} decoding="async" />
          </picture>
        )}
      </a>
      <span className="pbox-tag">{tr("تبلیغات")}</span>
    </aside>
  );
}
