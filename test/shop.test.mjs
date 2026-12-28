import test from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, cartLines, checkContact, mergeStock, moveStock, parseSizes, readCart, setLine, sizesText, STATUS, totals } from "../lib/shop-rules.ts";
import { DICT } from "../lib/i18n/dict.ts";

const shirt = { id: "a", name: "پیراهن", category: "x", price: 1000, photos: [], at: "", sizes: [{ label: "M", stock: 2 }, { label: "L", stock: 0 }] };
const hat = { id: "b", name: "کلاه", category: "x", price: 300, photos: [], at: "", sizes: [{ label: "", stock: 9 }] };

test("sizes and stock as the owner writes them", () => {
  assert.deepEqual(parseSizes("۲۰"), [{ label: "", stock: 20 }]);
  assert.deepEqual(parseSizes(" M: ۵\nL = 3\n\n۴۲-۴۴: 1"), [{ label: "M", stock: 5 }, { label: "L", stock: 3 }, { label: "42-44", stock: 1 }]);
  for (const bad of ["", "M", "M: 5\nM: 6", "M: -1"]) assert.equal(typeof parseSizes(bad), "string", bad);
  assert.deepEqual(parseSizes(sizesText(shirt.sizes)), shirt.sizes);
});

test("a sale while the product's form was open isn't undone", () => {
  const s = (m, l) => [{ label: "M", stock: m }, { label: "L", stock: l }];
  assert.deepEqual(mergeStock(s(5, 10), s(5, 3), s(4, 3)), s(4, 10));
});

test("the cart cookie can't bring in anything odd", () => {
  assert.deepEqual(readCart('[["a","M",2],["a","M",-1],["a","M",1.5],["a","M",99],[1,2,3],null]'), [["a", "M", 2]]);
  for (const bad of [undefined, "x", "{}", "null"]) assert.deepEqual(readCart(bad), []);
  assert.deepEqual(setLine([["a", "M", 1]], "a", "M", 50), [["a", "M", 10]]);
  assert.deepEqual(setLine([["a", "M", 1]], "a", "M", 0), []);
});

test("sums, shipping and what is left", () => {
  const lines = cartLines([["a", "M", 3], ["b", "", 1], ["gone", "", 1], ["a", "XL", 1]], [shirt, hat]);
  assert.deepEqual(lines.map((l) => l.short), [true, false]);
  assert.deepEqual(totals(lines, { shipping: 50, freeFrom: 0 }), { goods: 3300, shipping: 50, total: 3350 });
  assert.equal(totals(lines, { shipping: 50, freeFrom: 3300 }).shipping, 0);
  assert.equal(cartLines([["b", "", 1]], [{ ...hat, hidden: true }]).length, 0);
  const items = [{ pid: "a", name: "", size: "M", price: 1, n: 2 }];
  const after = moveStock([shirt, hat], items, -1);
  assert.equal(after[0].sizes[0].stock, 0);
  assert.deepEqual(moveStock(after, items, 1), [shirt, hat]);
});

test("the buyer's address", () => {
  const ok = { name: "علی رضایی", phone: "۰۹۱۲۳۴۵۶۷۸۹", city: "قائم‌شهر", address: "خیابان تهران، کوچهٔ ۳، پلاک ۴", postal: "۴۷۶۱۸-۱۲۳۴۵" };
  const c = checkContact(ok);
  assert.equal(c.phone, "09123456789");
  assert.equal(c.postal, "4761812345");
  for (const bad of [{ name: "" }, { phone: "123" }, { city: "" }, { address: "تهران" }, { postal: "123" }]) {
    const why = checkContact({ ...ok, ...bad });
    assert.ok(DICT[why], String(why));
  }
});

test("texts kept outside the pages are translated", () => {
  for (const t of [...Object.values(STATUS), ...CATEGORIES]) assert.ok(DICT[t], t);
});
