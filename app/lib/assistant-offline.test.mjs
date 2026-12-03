import test from "node:test";
import assert from "node:assert/strict";
import { buildOfflineAccountingReply, toLatinDigits } from "./assistant-offline.ts";

test("toLatinDigits silently normalizes Persian and Arabic digits", () => {
  assert.equal(toLatinDigits("۱۲۳۴۵۶۷۸۹۰ ٠١٢٣"), "1234567890 0123");
});

test("offline engine calculates sums", () => {
  assert.match(buildOfflineAccountingReply("جمع 1200 و 300"), /1,500/);
});

test("offline engine calculates subtraction", () => {
  assert.match(buildOfflineAccountingReply("1000 منهای 250"), /750/);
});

test("offline engine calculates average", () => {
  const reply = buildOfflineAccountingReply("میانگین 10 و 20 و 30");
  assert.match(reply, /20/);
  assert.match(reply, /60/);
});

test("offline engine separates income, expense and net profit with Persian digits", () => {
  const reply = buildOfflineAccountingReply("درآمد ۱۲۰۰ و هزینه ۳۰۰");
  assert.match(reply, /درآمد: 1,200/);
  assert.match(reply, /هزینه: 300/);
  assert.match(reply, /سود خالص: 900/);
});

test("offline engine handles reversed income and expense labels", () => {
  const reply = buildOfflineAccountingReply("هزینه 250 درآمد 900");
  assert.match(reply, /درآمد: 900/);
  assert.match(reply, /هزینه: 250/);
  assert.match(reply, /سود خالص: 650/);
});

test("offline engine calculates a stated tax rate without guessing", () => {
  const reply = buildOfflineAccountingReply("مالیات 9% مبلغ 1000");
  assert.match(reply, /90/);
  assert.match(reply, /1,090/);
});

test("offline engine calculates payroll totals", () => {
  const reply = buildOfflineAccountingReply("حقوق 2,000,000 برای 3 نفر");
  assert.match(reply, /6,000,000/);
});

test("offline engine checks trial balance totals", () => {
  const reply = buildOfflineAccountingReply("تراز بدهکار 1500 بستانکار 1500");
  assert.match(reply, /تراز است/);
});

test("offline engine reads an explicit invoice total", () => {
  const reply = buildOfflineAccountingReply("فاکتور جمع کل 1250");
  assert.match(reply, /1,250/);
});

test("offline engine requests the required details before preparing a journal entry", () => {
  const reply = buildOfflineAccountingReply("ثبت سند هزینه");
  assert.match(reply, /شرح معامله/);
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

test("offline engine returns a useful non-empty fallback for general questions", () => {
  const reply = buildOfflineAccountingReply("چطور برای درس خواندن برنامه‌ریزی کنم؟");
  assert.ok(reply.trim().length > 20);
  assert.doesNotMatch(reply, /دوباره تلاش کنید|تلاش مجدد/);
});

test("offline invoice analysis reconciles subtotal, discount, tax and total", () => {
  const reply = buildOfflineAccountingReply("فاکتور\nجمع اقلام: 1000\nتخفیف: 100\nمالیات: 90\nجمع کل: 990");
  assert.match(reply, /جمع اقلام/);
  assert.match(reply, /جمع محاسبه‌شده/);
  assert.match(reply, /990/);
  assert.match(reply, /پیشنهاد ثبت سند/);
  assert.doesNotMatch(reply, /هشدار مغایرت/);
});

test("offline invoice analysis warns when the stated total does not reconcile", () => {
  const reply = buildOfflineAccountingReply("فاکتور\nجمع اقلام: 1000\nتخفیف: 100\nمالیات: 90\nجمع کل: 950");
  assert.match(reply, /هشدار مغایرت/);
  assert.match(reply, /40/);
});

test("offline accounting immediately provides a labeled sample analysis when no amounts are supplied", () => {
  const reply = buildOfflineAccountingReply("برو تحلیل ثبت درآمد هزینه بکن");
  assert.match(reply, /مبلغ نمونه/);
  assert.match(reply, /100,000/);
  assert.match(reply, /65,000/);
  assert.match(reply, /35,000/);
  assert.match(reply, /بدهکار/);
  assert.match(reply, /بستانکار/);
  assert.match(reply, /1\./);
  assert.match(reply, /2\./);
  assert.doesNotMatch(reply, /پرسش دریافت شد/);
});

test("personal assistant scope rejects corporate accounting requests", () => {
  const reply = buildOfflineAccountingReply("محاسبه حقوق پرسنل و مالیات شرکت", { scope: "personal" });
  assert.match(reply, /فقط برای امور مالی شخصی است/);
  assert.doesNotMatch(reply, /حقوق پرسنل|مالیات شرکت|جمع حقوق/);
});
