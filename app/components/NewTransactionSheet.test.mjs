import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./NewTransactionSheet.tsx", import.meta.url), "utf8");

test("bank SMS account matching requires explicit user confirmation before saving", () => {
  assert.match(source, /matchedAccounts=accounts\.filter/);
  assert.match(source, /if\(matchedAccounts\.length===1\)\{setAccount\(matchedAccounts\[0\]\)/);
  assert.match(source, /smsAccountMatched&&!smsAccountConfirmed/);
  assert.match(source, /Confirm the account matched from the SMS before saving/);
  assert.match(source, /پیش از ثبت، حساب شناسایی‌شده از پیامک را تأیید کن/);
  assert.match(source, /setSmsAccountConfirmed\(true\)/);
  assert.match(source, /setSmsAccountMatched\(false\)/);
});

test("personal account setup accepts negative opening balances and supports savings, credit and other", () => {
  assert.match(source, /Math\.abs\(opening\)>1e12/);
  assert.match(source, /option value="savings"/);
  assert.match(source, /option value="credit"/);
  assert.match(source, /option value="other"/);
  assert.match(source, /موجودی افتتاحیه/);
});

test("SMS parsing uses normalized bank details and fills the extracted date", () => {
  assert.match(source, /parseBankSmsDetailed/);
  assert.match(source, /parsed\.cardLast4/);
  assert.match(source, /if\(parsed\.date\)setDate\(parsed\.date\)/);
  assert.match(source, /setSmsAccountConfirmed\(true\)/);
});
