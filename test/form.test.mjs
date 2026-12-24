import test from "node:test";
import assert from "node:assert/strict";
import { headerUrl, withError } from "../lib/form.ts";

test("redirect addresses are ASCII, and what is already encoded stays", () => {
  assert.equal(headerUrl("/نساجی-برد/?comment=sent#comments"), `${encodeURI("/نساجی-برد/")}?comment=sent#comments`);
  assert.equal(headerUrl("/%d9%86/?a=1"), "/%d9%86/?a=1");
  assert.equal(headerUrl("https://example.com/a?b=c&d=e"), "https://example.com/a?b=c&d=e");
  for (const u of ["/خبر ۱/", "/\ud800/", "/a\r\nX: 1/"]) assert.match(headerUrl(u), /^[\x21-\x7e]+$/);
});

test("an error message goes before the #part of the address", () => {
  assert.equal(withError("/a/#r-1", "x"), "/a/?error=x#r-1");
  assert.equal(withError("/a/", "x y"), "/a/?error=x%20y");
});
