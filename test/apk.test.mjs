import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";

test("the published checksum is the app file's", () => {
  const sum = crypto.createHash("sha256").update(fs.readFileSync("app-files/nassajisport.apk")).digest("hex");
  assert.equal(fs.readFileSync("public/nassajisport.apk.sha256", "utf8"), `${sum}  nassajisport.apk\n`);
});
