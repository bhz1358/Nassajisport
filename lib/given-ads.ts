import { getAds, saveAds, type Ad } from "./ads";
import { readStore, writeStore } from "./store";

// Ads that come with the code (their files are in public/banners). Each is put into the panel's
// list once; after that it is an ad like the others, changed or deleted in the panel.
const GIVEN: Omit<Ad, "createdAt">[] = [
  { id: "hasanloo", slot: 4, title: "گروه صنعتی حسنلو؛ فروش و تولید ماشین‌آلات نانوایی", image: "/banners/hasanloo-bakery.webp", url: "https://www.hasanloobaker.ir/", enabled: true },
];

export function addGivenAds() {
  const done = readStore<string[]>("given-ads", () => []);
  const fresh = GIVEN.filter((a) => !done.includes(a.id));
  if (!fresh.length) return;
  const ads = getAds();
  saveAds([...ads, ...fresh.filter((a) => !ads.some((x) => x.id === a.id)).map((a) => ({ ...a, createdAt: new Date().toISOString() }))]);
  writeStore("given-ads", [...done, ...fresh.map((a) => a.id)]);
}
