import test from "node:test";
import assert from "node:assert/strict";
import { cleanDoor, suggestDoor } from "../lib/admin-door.ts";

test("the sign-in address: accepted as a name or a full address, easy ones refused", () => {
  assert.deepEqual(cleanDoor(" My-Door-27 "), { name: "my-door-27" });
  assert.deepEqual(cleanDoor("https://example.com/panel/my-door-27/"), { name: "my-door-27" });
  assert.deepEqual(cleanDoor("kaj-sabz-۲۷"), { name: "kaj-sabz-27" });
  for (const v of ["", "ab", "admin1", "nassajisport", "در مخفی", "a/b/c/d/e", "../../etc", "x".repeat(41), "-abcdef"]) assert.ok("error" in cleanDoor(v), v);
  for (let i = 0; i < 50; i++) assert.ok("name" in cleanDoor(suggestDoor()));
});
