import { test } from "node:test";
import assert from "node:assert/strict";
import { pagePolicy } from "../lib/csp.ts";

const scripts = (p) => p.split("; ").find((d) => d.startsWith("script-src "));

test("scripts run only from this site or with the page's nonce", () => {
  assert.equal(scripts(pagePolicy("abc==")), "script-src 'self' 'nonce-abc=='");
  assert.match(pagePolicy("abc=="), /script-src-attr 'none'/);
  assert.equal(scripts(pagePolicy("abc==", { loose: true })), "script-src 'self' 'unsafe-inline'");
});

test("posts' video players and the voice rooms are let through", () => {
  const p = pagePolicy("n");
  for (const h of ["https://www.aparat.com", "https://www.youtube.com", "https://player.vimeo.com", "wss://nassajisport.com"]) assert.ok(p.includes(h), h);
});
