import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { fitToFrame } from "../lib/photo-frame.ts";
import { dropPhotos, fingerprint, photosIn, samePhoto } from "../lib/same-photo.ts";

const BANNER = "public/banners/nassaji-sport-banner.webp";
const print = async (img) => fingerprint((await fitToFrame(await img.toBuffer())).buffer);
const crop = (left) => sharp(BANNER).extract({ left, top: 0, width: 900, height: 506 });

test("a photo compressed again or resized is the same one; other photos are not", async () => {
  const a = await print(crop(0).jpeg({ quality: 95 }));
  const again = await print(crop(0).resize(1280, 720).jpeg({ quality: 80 }));
  const other = await print(crop(700).jpeg());
  assert.ok(samePhoto(a, again));
  assert.ok(!samePhoto(a, other));
  assert.equal(await fingerprint(Buffer.from("not a photo")), undefined);
});

test("two posters of one template with another score stay", async () => {
  const poster = async (t) =>
    print(crop(0).composite([{ input: Buffer.from(`<svg width="900" height="506"><text x="60" y="440" font-size="70" fill="#fff">${t}</text></svg>`) }]).jpeg());
  assert.ok(!samePhoto(await poster("NASSAJI 2 - 1"), await poster("NASSAJI 2 - 0")));
});

test("photos are taken out of the text with their own paragraph or figure only", () => {
  const html = '<p>متن</p><p><img src="/a.webp" alt=""></p><figure><img src="/b.webp"><figcaption>ب</figcaption></figure><p>آخر <img src="/a.webp"></p><video src="/v.mp4"></video>';
  assert.deepEqual(photosIn(html), ["/a.webp", "/b.webp", "/a.webp"]);
  assert.equal(dropPhotos(html, (_, i) => i > 0), '<p>متن</p><p><img src="/a.webp" alt=""></p><p>آخر </p><video src="/v.mp4"></video>');
});
