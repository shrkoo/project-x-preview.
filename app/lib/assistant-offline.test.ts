import test from "node:test";
import assert from "node:assert/strict";
import { toLatinDigits } from "./assistant-offline.ts";

test("toLatinDigits normalizes Persian and Arabic digits without changing other text", () => {
  assert.equal(toLatinDigits("۱۲۳۴۵۶۷۸۹۰ ٠١٢٣"), "1234567890 0123");
  assert.equal(toLatinDigits("تومان ۱۲۵۰"), "تومان 1250");
});
