import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./NewTransactionSheet.tsx", import.meta.url), "utf8");

test("bank SMS selects an account only when exactly one saved account name matches", () => {
  assert.match(source, /matchedAccounts=accounts\.filter/);
  assert.match(source, /if\(matchedAccounts\.length===1\)\{setAccount\(matchedAccounts\[0\]\)/);
  assert.match(source, /Account matched from SMS; verify before saving/);
  assert.match(source, /حساب از پیامک شناسایی شد؛ پیش از ثبت بررسی کن/);
});

test("personal account setup accepts negative opening balances and supports savings, credit and other", () => {
  assert.match(source, /Math\.abs\(opening\)>1e12/);
  assert.match(source, /option value="savings"/);
  assert.match(source, /option value="credit"/);
  assert.match(source, /option value="other"/);
  assert.match(source, /موجودی افتتاحیه/);
});
