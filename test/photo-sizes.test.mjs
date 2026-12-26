import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { bodyPhoto, photoSet } from "../lib/photo-sizes.ts";

const cwd = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "photos-"));
process.chdir(dir);
const { resizedPhoto } = await import("../lib/photo-resize.ts");
process.chdir(cwd);
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test("smaller copies are offered for local photos only", () => {
  const p = photoSet("/uploads/2026/عکس تیم, ۱.jpg", "440px");
  assert.equal(p.src, "/uploads/2026/عکس تیم, ۱.jpg");
  const parts = p.srcSet.split(", ");
  assert.equal(parts.length, 5);
  for (const c of parts) assert.match(c, /^\/uploads\/[\x21-\x7e]+\.jpg\?w=\d+ \d+w$/);
  assert.ok(!parts[0].slice(0, -5).includes(","));
  assert.match(photoSet("/uploads/a%20b.webp", "1px").srcSet, /^\/uploads\/a%20b\.webp\?w=320 320w/);
  for (const src of ["https://x.ir/a.jpg", "/uploads/a.gif", "/logo.webp", "/uploads/a.jpg?w=320"]) {
    assert.deepEqual(photoSet(src, "1px"), { src });
    assert.equal(bodyPhoto(src), src);
  }
  assert.equal(bodyPhoto("/uploads/a.jpg"), "/uploads/a.jpg?w=1200");
});

test("a copy has the asked width, is kept, and the original is used when it is small", async () => {
  const f = path.join(dir, "a.jpg");
  const noise = { create: { width: 1000, height: 500, channels: 3, background: "#123", noise: { type: "gaussian", mean: 120, sigma: 40 } } };
  await sharp(noise).jpeg({ quality: 95 }).toFile(f);
  const st = fs.statSync(f);
  const [a, b] = await Promise.all([resizedPhoto(f, st, 480), resizedPhoto(f, st, 480)]);
  const meta = await sharp(a).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ["webp", 480, 240]);
  assert.equal(a, b); // made once
  assert.deepEqual(await resizedPhoto(f, st, 480), a);
  assert.equal(await resizedPhoto(f, st, 1200), undefined);
  assert.equal(await resizedPhoto(f, st, 481), undefined);
  // Phone photos carry their rotation in EXIF.
  const r = path.join(dir, "r.jpg");
  await sharp(noise).withMetadata({ orientation: 6 }).jpeg({ quality: 95 }).toFile(r);
  const rm = await sharp(await resizedPhoto(r, fs.statSync(r), 320)).metadata();
  assert.deepEqual([rm.width, rm.height], [320, 640]);
  fs.writeFileSync(path.join(dir, "bad.jpg"), "nope");
  assert.equal(await resizedPhoto(path.join(dir, "bad.jpg"), fs.statSync(path.join(dir, "bad.jpg")), 320), undefined);
  // More at once than are made together: all of them come back.
  const all = await Promise.all([320, 800].flatMap((w) => [f, r].map((x) => resizedPhoto(x, fs.statSync(x), w))));
  assert.equal(all.filter(Boolean).length, 3);
});
