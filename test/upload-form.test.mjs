import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { postForm } from "../lib/upload-form.ts";

const listen = (handler) => new Promise((ok) => { const s = http.createServer(handler).listen(0, "127.0.0.1", () => ok(s)); });
const form = (size) => { const fd = new FormData(); fd.set("chat_id", "7"); fd.set("caption", "سلام"); fd.set("video", new Blob([Buffer.alloc(size, 1)], { type: "video/mp4" }), "v.mp4"); return fd; };

test("a slow upload that keeps moving outlives the idle limit and arrives whole", async (t) => {
  const parts = [];
  const s = await listen((q, r) => {
    q.on("data", (c) => { parts.push(c); q.pause(); setTimeout(() => q.resume(), 15); });
    q.on("end", async () => {
      const fd = await new Response(Buffer.concat(parts), { headers: { "content-type": q.headers["content-type"] } }).formData();
      r.end(JSON.stringify({ caption: fd.get("caption"), size: fd.get("video").size }));
    });
  });
  t.after(() => { s.closeAllConnections(); s.close(); });
  // The system itself holds a few megabytes on the way: the limit is longer than those take.
  const start = Date.now();
  const res = await postForm(`http://127.0.0.1:${s.address().port}/`, form(20e6), { idleMs: 2500 });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { caption: "سلام", size: 20e6 });
  assert.ok(Date.now() - start > 2500, "longer than the idle limit");
});

test("a connection that stands still is given up", async (t) => {
  const s = await listen((q) => q.pause());
  t.after(() => { s.closeAllConnections(); s.close(); });
  await assert.rejects(postForm(`http://127.0.0.1:${s.address().port}/`, form(20e6), { idleMs: 300 }), { code: "ETIMEDOUT" });
});
