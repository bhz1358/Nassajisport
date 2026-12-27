import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { addressOf, postSms } from "../lib/sms-post.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sms-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", `${dir}/k`, "-out", `${dir}/c`, "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
const key = fs.readFileSync(`${dir}/k`), cert = fs.readFileSync(`${dir}/c`);
fs.rmSync(dir, { recursive: true });
const listen = (s) => new Promise((r) => s.listen(0, "127.0.0.1", () => r(s.address().port)));

test("the first TLS message fits in one packet, and a connection that hangs is tried again", async () => {
  const got = [];
  const site = https.createServer({ key, cert }, (q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push([q.method, q.url, b]); r.end('{"code":"12345"}'); }); });
  const port = await listen(site);
  let n = 0;
  const hello = [];
  const socks = [];
  // Stands between: swallows the first connection, passes the second on.
  const mid = net.createServer((c) => {
    socks.push(c);
    c.on("error", () => {});
    const first = ++n === 1;
    c.once("data", (d) => {
      hello.push(d.length);
      if (first) return;
      const up = net.connect(port, "127.0.0.1", () => { up.write(d); c.pipe(up).pipe(c); });
      up.on("error", () => {});
    });
  });
  const mp = await listen(mid);
  const r = await postSms(`https://localhost:${mp}/api/x`, { to: "09120000000" }, { connectMs: 700, tls: { ca: cert, family: 4 } });
  assert.deepEqual(r, { status: 200, body: '{"code":"12345"}' });
  assert.deepEqual(got, [["POST", "/api/x", '{"to":"09120000000"}']]);
  assert.equal(n, 2);
  assert.ok(Math.max(...hello) < 1300, `${hello}`);
  // Another certificate is refused before anything is sent.
  await assert.rejects(postSms(`https://localhost:${port}/`, {}, { tries: 1, tls: { family: 4 } }), /TLS/);
  assert.equal(got.length, 1);
  socks.forEach((s) => s.destroy());
  mid.close();
  site.closeAllConnections();
  site.close();
});

test("a request that was sent is never sent again", async () => {
  let n = 0;
  const site = https.createServer({ key, cert }, () => { n++; });
  const port = await listen(site);
  await assert.rejects(postSms(`https://localhost:${port}/`, {}, { answerMs: 300, tls: { ca: cert, family: 4 } }), /پاسخ نیامد/);
  assert.equal(n, 1);
  site.closeAllConnections();
  site.close();
});

test("the address: asked directly, then from the system, then the known one", async () => {
  const never = () => new Promise(() => {});
  const no = async () => { throw new Error("ENOTFOUND"); };
  assert.equal(await addressOf("x.test", [async () => ["1.2.3.4"], never]), "1.2.3.4");
  assert.equal(await addressOf("x.test", [no, async () => ["5.6.7.8"]]), "5.6.7.8");
  assert.equal(await addressOf("console.melipayamak.com", [never, never], 20), "85.198.11.3");
  await assert.rejects(addressOf("x.test", [no, never], 20), /DNS/);
});
