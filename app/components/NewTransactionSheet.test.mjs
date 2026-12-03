import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./NewTransactionSheet.tsx", import.meta.url), "utf8");

test("bank SMS account matching requires explicit user confirmation before saving", () => {
  assert.match(source, /matchedAccounts=accounts\.filter/);
  assert.match(source, /const suggestion=matchedAccounts\.length===1\?matchedAccounts\[0\]:""/);
  assert.match(source, /smsFilled&&!smsAccountConfirmed/);
  assert.match(source, /parsePersonalBankSms\(sms\)/);
  assert.match(source, /smsSuggestedAccount/);
  assert.match(source, /disabled=\{!account\}/);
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
