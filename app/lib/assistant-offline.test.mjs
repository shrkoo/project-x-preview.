import test from "node:test";
import assert from "node:assert/strict";
import { buildOfflineAccountingReply, toLatinDigits } from "./assistant-offline.ts";

test("toLatinDigits silently normalizes Persian and Arabic digits", () => {
  assert.equal(toLatinDigits("۱۲۳۴۵۶۷۸۹۰ ٠١٢٣"), "1234567890 0123");
});

test("offline personal assistant calculates arithmetic", () => {
  assert.match(buildOfflineAccountingReply("جمع 1200 و 300"), /1,500/);
  assert.match(buildOfflineAccountingReply("1000 منهای 250"), /750/);
  assert.match(buildOfflineAccountingReply("میانگین 10 و 20 و 30"), /20/);
});

test("offline personal assistant compares entered income and expenses without business margin", () => {
  const reply = buildOfflineAccountingReply("درآمد ۱۲۰۰ و هزینه ۳۰۰");
  assert.match(reply, /درآمد ثبت‌شده یا واردشده: 1,200/);
  assert.match(reply, /هزینه ثبت‌شده یا واردشده: 300/);
  assert.match(reply, /مازاد جریان این دو رقم: 900/);
  assert.doesNotMatch(reply, /حاشیه سود/);
});

test("offline personal finance net excludes transfers", () => {
  const reply = buildOfflineAccountingReply("جریان مالی شخصی من را تحلیل کن", {
    currency: "تومان",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    items: [
      { amount: 900, kind: "income", date: "2026-12-01" },
      { amount: 300, kind: "expense", date: "2026-12-02" },
      { amount: 500, kind: "transfer", date: "2026-12-03" }
    ]
  });
  assert.match(reply, /درآمد ثبت‌شده در دوره: 900/);
  assert.match(reply, /هزینه ثبت‌شده در دوره: 300/);
  assert.match(reply, /مازاد جریان ثبت‌شده: 600/);
  assert.match(reply, /انتقال بین حساب‌ها درآمد یا هزینه محسوب نشده است/);
});

test("offline period analysis excludes transactions with unknown dates", () => {
  const reply = buildOfflineAccountingReply("جریان مالی شخصی را تحلیل کن", {
    currency: "تومان",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    items: [
      { amount: 1000, kind: "income" },
      { amount: 100, kind: "expense", date: "2026-12-02" }
    ]
  });
  assert.match(reply, /درآمد ثبت‌شده در دوره: 0/);
  assert.match(reply, /هزینه ثبت‌شده در دوره: 100/);
});

test("offline personal assistant totals available account balances", () => {
  const reply = buildOfflineAccountingReply("موجودی حساب‌ها چقدر است؟", {
    currency: "تومان",
    accounts: [{ name: "ملی", balance: 100 }, { name: "بلو", balance: 250 }]
  });
  assert.match(reply, /350/);
});

test("personal purchase receipt analysis checks arithmetic without journal entries", () => {
  const reply = buildOfflineAccountingReply("رسید خرید\nجمع اقلام: 1000\nتخفیف: 100\nمالیات: 90\nجمع کل: 990");
  assert.match(reply, /جمع محاسبه‌شده/);
  assert.match(reply, /990/);
  assert.match(reply, /پیش از ثبت/);
  assert.doesNotMatch(reply, /بدهکار|بستانکار|ثبت سند/);
});

test("business-only accounting functions are explicitly out of scope", () => {
  for (const prompt of ["تراز آزمایشی", "حقوق و دستمزد ۳ کارمند", "ثبت سند حسابداری", "نقطه سربه‌سر کسب‌وکار"]) {
    assert.match(buildOfflineAccountingReply(prompt), /در نسخه شخصی هما فعال نیست/);
  }
});

test("personal analysis never invents sample income or expense amounts", () => {
  const reply = buildOfflineAccountingReply("برو تحلیل ثبت درآمد هزینه بکن");
  assert.match(reply, /تراکنش مالی کافی/);
  assert.match(reply, /هیچ مبلغ نمونه‌ای/);
  assert.doesNotMatch(reply, /100,000|65,000|35,000/);
});

test("offline assistant provides a useful response for general questions", () => {
  const reply = buildOfflineAccountingReply("چطور برای درس خواندن برنامه‌ریزی کنم؟");
  assert.ok(reply.trim().length > 20);
});
