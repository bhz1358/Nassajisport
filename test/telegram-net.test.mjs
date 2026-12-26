import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { getFrom, isTelegramIp, knownAddresses, telegramAddresses } from "../lib/telegram-net.ts";

test("a filter page's address is not believed; Telegram's own answer is", async () => {
  assert.deepEqual(await telegramAddresses("t.me", async () => ["10.10.34.36"]), ["149.154.167.99"]);
  assert.deepEqual(await telegramAddresses("t.me", async () => { throw new Error("ENOTFOUND"); }), ["149.154.167.99"]);
  assert.deepEqual(await telegramAddresses("t.me", async () => ["149.154.167.50"]), ["149.154.167.50"]);
});

test("known addresses are Telegram's (carried by the VPN), and only for its hosts", () => {
  for (const h of ["t.me", "cdn1.telesco.pe", "cdn4.cdn-telegram.org", "cdn5.telesco.pe"]) assert.ok(knownAddresses(h)?.length && knownAddresses(h).every(isTelegramIp), h);
  for (const h of ["example.com", "t.me.example.com", "cdn4.telesco.pe.example.com"]) assert.equal(knownAddresses(h), undefined);
});

test("the request goes to the given address, with the name kept and the certificate checked", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tgnet-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${dir}/k`, "-out", `${dir}/c`, "-days", "2", "-subj", "/CN=t.me", "-addext", "subjectAltName=DNS:t.me"], { stdio: "ignore" });
  const cert = fs.readFileSync(`${dir}/c`);
  const srv = https.createServer({ key: fs.readFileSync(`${dir}/k`), cert }, (q, r) => r.end(`${q.headers.host} ${q.url}`));
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();
  try {
    const res = await getFrom(new URL("https://t.me/s/x?before=5"), "127.0.0.1", {}, { port, ca: cert });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /^t\.me(:\d+)? \/s\/x\?before=5$/);
    await assert.rejects(getFrom(new URL("https://t.me/"), "127.0.0.1", {}, { port }), /certificate/i);
    await assert.rejects(getFrom(new URL("https://telegram.me/"), "127.0.0.1", {}, { port, ca: cert }), /altnames|certificate/i);
  } finally {
    srv.close();
    fs.rmSync(dir, { recursive: true });
  }
});
