import test from "node:test";
import assert from "node:assert/strict";
import { buildOfflineAccountingReply } from "./assistant-offline.ts";

test("offline engine calculates sums using Latin digits", () => {
  const reply = buildOfflineAccountingReply("جمع 1200 و 300");
  assert.match(reply, /1,500/);
});

test("offline engine calculates subtraction", () => {
  const reply = buildOfflineAccountingReply("1000 منهای 250");
  assert.match(reply, /750/);
});

test("offline engine calculates a stated tax rate without guessing", () => {
  const reply = buildOfflineAccountingReply("مالیات 9% مبلغ 1000");
  assert.match(reply, /90/);
  assert.match(reply, /1,090/);
});

test("offline engine requests the required details before preparing a journal entry", () => {
  const reply = buildOfflineAccountingReply("ثبت سند و هزینه را شروع کنید");
  assert.match(reply, /شرح سند/);
  assert.match(reply, /بدون تأیید/);
});

test("offline engine derives profit from recorded transactions and excludes transfers", () => {
  const reply = buildOfflineAccountingReply("سود خالص من چقدر است؟", {
    currency: "تومان",
    items: [
      { amount: 900, kind: "income" },
      { amount: 300, kind: "expense" },
      { amount: 500, kind: "transfer" }
    ]
  });
  assert.match(reply, /600/);
  assert.match(reply, /900/);
  assert.match(reply, /300/);
});

test("offline engine totals account balances", () => {
  const reply = buildOfflineAccountingReply("موجودی حساب‌ها چقدر است؟", {
    currency: "تومان",
    accounts: [{ name: "ملی", balance: 100 }, { name: "بلو", balance: 250 }]
  });
  assert.match(reply, /350/);
});

test("offline engine normalizes Persian digits and calculates net income", () => {
  const reply = buildOfflineAccountingReply("درآمد ۱۲۰۰ و هزینه ۳۰۰");
  assert.match(reply, /1,200/);
  assert.match(reply, /300/);
  assert.match(reply, /900/);
});
