import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { calculateAccountBalances, collectAccountNames, buildCumulativeExpenseSeries, filterDeletedAccountNames, resolveActiveAccountNames, sumAccountBalances, compareWeeklyExpenses, localDateKey, localDateOffset, isValidTransfer, parseBankSms, summarizeTransactions, validatePersonalTransaction, resolvePersonalTransactionTitle, transferValidationMessage, nextRecurringDate } from "./personal-finance.ts";
import { parseMoney, formatMoney as formatSharedMoney, formatMoneyInput } from "./money.ts";
import { profilePreferences, localeForPreferences, formatDate } from "./regional-preferences.ts";
import { pointFor } from "./chart-geometry.ts";

test("date keys and offsets use the device local calendar day", () => {
  assert.equal(localDateKey(new Date(2026, 10, 27, 23, 59, 59)), "2026-11-27");
  assert.equal(localDateOffset(1, new Date(2026, 10, 27, 12)), "2026-11-28");
  assert.equal(formatDate("2026-11-27", profilePreferences("IR")), "۱۴۰۵/۰۹/۰۶");
  assert.equal(formatDate("2026-11-27", profilePreferences("US")), "11/27/2026");
});

test("recurring dates support daily, weekly, monthly and yearly schedules without month-end drift", () => {
  assert.equal(nextRecurringDate("2026-11-27","daily"), "2026-11-28");
  assert.equal(nextRecurringDate("2026-11-27","weekly"), "2026-12-04");
  assert.equal(nextRecurringDate("2026-01-31","monthly","2026-01-31"), "2026-02-28");
  assert.equal(nextRecurringDate("2026-02-28","monthly","2026-01-31"), "2026-03-31");
  assert.equal(nextRecurringDate("2024-02-29","yearly","2024-02-29"), "2025-02-28");
  assert.equal(nextRecurringDate("2027-02-28","yearly","2024-02-29"), "2028-02-29");
  assert.equal(nextRecurringDate("not-a-date","monthly"), null);
});

test("cumulative expense series sorts calendar dates before building the running total", () => {
  const result = buildCumulativeExpenseSeries(
    ["2026-12-09", "2026-12-01", "2026-12-07", "2026-12-08"],
    [
      { date: "2026-12-09", amount: 0 },
      { date: "2026-12-07", amount: 1270010 },
      { date: "2026-12-08", amount: 50000 },
    ],
  );
  assert.deepEqual(result.dates, ["2026-12-01", "2026-12-07", "2026-12-08", "2026-12-09"]);
  assert.deepEqual(result.cumulativeValues, [0, 1270010, 1320010, 1320010]);
});

test("ten-day Azar series aligns ascending dates with daily and cumulative values", () => {
  const dates = Array.from({ length: 10 }, (_, index) => `2026-11-${String(22 + index).padStart(2, "0")}`);
  const result = buildCumulativeExpenseSeries(dates.slice().reverse(), [
    { date: dates[6], amount: 1270010 },
    { date: dates[7], amount: 50000 },
  ]);
  assert.deepEqual(result.dates, dates);
  assert.deepEqual(result.dailyValues, [0, 0, 0, 0, 0, 0, 1270010, 50000, 0, 0]);
  assert.deepEqual(result.cumulativeValues, [0, 0, 0, 0, 0, 0, 1270010, 1320010, 1320010, 1320010]);
  assert.ok(result.cumulativeValues.every((value, index, values) => index === 0 || value >= values[index - 1]));
});

test("cumulative expense series is monotonic and stays flat on zero-spend days", () => {
  const result = buildCumulativeExpenseSeries(
    ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"],
    [
      { date: "2026-11-01", amount: 50000 },
      { date: "2026-11-03", amount: 120000 },
      { date: "2026-11-03", amount: 30000 },
      { date: "2026-11-06", amount: 90000 },
      { date: "2026-11-04", amount: -10 },
    ],
  );
  assert.deepEqual(result.dailyValues, [50000, 0, 150000, 0, 0]);
  assert.deepEqual(result.cumulativeValues, [50000, 50000, 200000, 200000, 200000]);
  assert.equal(result.total, 200000);
  assert.ok(result.cumulativeValues.every((value, index, values) => index === 0 || value >= values[index - 1]));
});

test("opening balances are included before income, expense and transfers", () => {
  const events = [{ id: "expense", kind: "expense", amount: 250, account: "Cash" }, { id: "transfer", kind: "transfer", amount: 100, fromAccount: "Cash", toAccount: "Bank" }];
  assert.deepEqual(calculateAccountBalances(events, { Cash: 1000, Bank: 50 }), { Cash: 650, Bank: 150 });
});

test("account balances preserve unassigned transactions and ignore malformed amounts or partial transfers", () => {
  const events = [
    { id: "legacy-expense", kind: "expense", amount: 100 },
    { id: "income", kind: "income", amount: 200, account: "Bank" },
    { id: "transfer", kind: "transfer", amount: 50, fromAccount: "Bank", toAccount: "Cash" },
    { id: "partial-transfer", kind: "transfer", amount: 900, fromAccount: "Bank" },
    { id: "negative-expense", kind: "expense", amount: -20, account: "Cash" },
  ];
  assert.deepEqual(calculateAccountBalances(events, { Cash: 100, Bank: 200 }), { Cash: 150, Bank: 350, "نقدی": -100 });
  assert.deepEqual(summarizeTransactions(events), { income: 200, expense: 100 });
});

test("transfer changes account balances but not income or expense totals", () => {
  const events = [
    { id: "i", kind: "income", amount: 1000, account: "Cash" },
    { id: "e", kind: "expense", amount: 200, account: "Cash" },
    { id: "t", kind: "transfer", amount: 300, fromAccount: "Cash", toAccount: "Bank" },
  ];
  assert.deepEqual(summarizeTransactions(events), { income: 1000, expense: 200 });
  assert.deepEqual(calculateAccountBalances(events), { Cash: 500, Bank: 300 });
  const accountBalances = calculateAccountBalances(events, { Cash: 1000, Bank: 250 });
  assert.equal(Object.values(accountBalances).reduce((sum, value) => sum + value, 0), 1000 + 250 + 1000 - 200);
  assert.equal(isValidTransfer(300, "Cash", "Bank"), true);
  assert.equal(isValidTransfer(300, "Cash", "Cash"), false);
  assert.equal(isValidTransfer(0, "Cash", "Bank"), false);
});

test("shared money formatter is unsigned by default and only shows an explicit negative sign", () => {
  const locale = "fa-IR-u-ca-persian-nu-arabext";
  assert.equal(formatSharedMoney(-10, "IRT", locale), "\u2066۱۰ تومان\u2069");
  assert.equal(formatSharedMoney(-10, "IRT", locale, {showSign:true}), "\u2066−۱۰ تومان\u2069");
  assert.equal(formatSharedMoney(1000, "IRT", locale), "\u2066۱,۰۰۰ تومان\u2069");
  assert.equal(formatSharedMoney(0, "IRT", locale), "\u2066۰ تومان\u2069");
});

test("amount input uses Persian digits and the Persian thousands separator", () => {
  assert.equal(formatMoneyInput(100000, localeForPreferences(profilePreferences("IR")), 0), "۱۰۰,۰۰۰");
  assert.equal(formatMoneyInput(100000, localeForPreferences(profilePreferences("US")), 0), "100,000");
});

test("shared validation accepts a positive amount and rejects zero", () => {
  assert.equal(validatePersonalTransaction(100), null);
  assert.equal(validatePersonalTransaction(0), "مبلغ باید بیشتر از صفر باشد");
  assert.equal(validatePersonalTransaction(-100), "مبلغ باید بیشتر از صفر باشد");
  assert.equal(validatePersonalTransaction(Number.NaN), "مبلغ باید بیشتر از صفر باشد");
  assert.equal(validatePersonalTransaction(Number.POSITIVE_INFINITY), "مبلغ باید بیشتر از صفر باشد");
});

test("a missing title falls back to category, then transaction kind", () => {
  assert.equal(resolvePersonalTransactionTitle("", "خوراک", "expense"), "خوراک");
  assert.equal(resolvePersonalTransactionTitle("  ", "", "income"), "درآمد");
  assert.equal(resolvePersonalTransactionTitle("فروشگاه", "خرید", "expense"), "فروشگاه");
});

test("personal transaction draft permits zero accounts or a selected account", () => {
  const withoutAccount = { amount: parseMoney("۱۰۰٬۰۰۰", "IRT"), account: undefined };
  const withAccount = { amount: parseMoney("100,000", "IRT"), account: "نقدی" };
  assert.equal(validatePersonalTransaction(withoutAccount.amount), null);
  assert.equal(withoutAccount.account, undefined);
  assert.equal(validatePersonalTransaction(withAccount.amount), null);
  assert.equal(withAccount.account, "نقدی");
});

test("transfer validation explains the first actionable problem", () => {
  assert.equal(transferValidationMessage(0, [], "", ""), "مبلغ را وارد کنید");
  assert.equal(transferValidationMessage(100, ["Cash"], "Cash", ""), "برای انتقال ابتدا دو حساب بسازید");
  assert.equal(transferValidationMessage(100, ["Cash", "Bank"], "Cash", ""), "حساب مبدأ و مقصد را انتخاب کنید");
  assert.equal(transferValidationMessage(100, ["Cash", "Bank"], "Cash", "Cash"), "حساب مبدأ و مقصد باید متفاوت باشند");
  assert.equal(transferValidationMessage(100, ["Cash", "Bank"], "Cash", "Bank"), null);
});

test("legacy transfer pairs stay out of income/expense totals while preserving both account movements", () => {
  const legacy = [
    { id: "old-out", kind: "expense", category: "Transfer", amount: 50, account: "Cash" },
    { id: "old-in", kind: "income", category: "Transfer", amount: 50, account: "Bank" },
  ];
  assert.deepEqual(summarizeTransactions(legacy), { income: 0, expense: 0 });
  assert.deepEqual(calculateAccountBalances(legacy), { Cash: -50, Bank: 50 });
});

const smsCases = [
  ["واریز: مبلغ ۱,۲۵۰,۰۰۰ ریال", { amount: 1250000, kind: "income" }],
  ["برداشت از کارت به مبلغ ۲۵۰٬۰۰۰ ریال", { amount: 250000, kind: "expense" }],
  ["مبلغ: ۵۰۰۰۰۰۰ ریال بابت واریز", { amount: 5000000, kind: "income" }],
  ["خرید مبلغ ۱۲۳٬۴۵۶ ریال", { amount: 123456, kind: "expense" }],
  ["واریز به حساب شما 2,450,000 ریال", { amount: 2450000, kind: "income" }],
  ["برداشت ۲۵۰٬۰۰۰ ریال از کارت بانک ملت 6037****1234", { amount: 250000, kind: "expense", bankName: "ملت", last4: "1234" }],
  ["واریز ۱,۰۰۰,۰۰۰ ریال از بانک ملی کارت ****5678", { amount: 1000000, kind: "income", bankName: "ملی", last4: "5678" }],
];
for (const [message, expected] of smsCases) test(`bank SMS parses ${message}`, () => assert.deepEqual(parseBankSms(message), expected));
test("unrecognized bank message returns null", () => assert.equal(parseBankSms("موجودی حساب شما ۱۰۰۰۰۰ ریال"), null));


test("grouped Latin and Persian amounts parse in the selected Toman currency", () => {
  assert.equal(parseMoney("100,000", "IRT"), 100000);
  assert.equal(parseMoney("۱۰۰٬۰۰۰", "IRT"), 100000);
  assert.equal(parseMoney("۱۰۰٬۰۰۰", "IRR"), 100000);
});

test("shared money formatter keeps signs, grouping, and Toman after the amount", () => {
  const positiveToman = formatSharedMoney(1234567, "IRT", "fa-IR");
  const negativeToman = formatSharedMoney(-1234567, "IRT", "fa-IR");
  const positiveUsd = formatSharedMoney(1234567, "USD", "en-US");
  const negativeUsd = formatSharedMoney(-1234567, "USD", "en-US");
  assert.ok(positiveToman.includes("۱,۲۳۴,۵۶۷ تومان") && !positiveToman.includes("+"));
  assert.ok(!negativeToman.includes("−۱,۲۳۴,۵۶۷") && negativeToman.includes("۱,۲۳۴,۵۶۷ تومان"));
  assert.ok(!positiveUsd.includes("+") && positiveUsd.includes("1,234,567") && positiveUsd.includes("$"));
  assert.ok(!negativeUsd.includes("−1,234,567") && negativeUsd.includes("1,234,567") && negativeUsd.includes("$"));
  assert.ok(formatSharedMoney(-1234567,"IRT","fa-IR",{showSign:true}).includes("−۱,۲۳۴,۵۶۷ تومان"));
});


test("ten Azar chart points share RTL x/y/date labels from 1 Azar right to 10 Azar left", () => {
  const dates = Array.from({ length: 10 }, (_, index) => {
    const date = new Date(2026, 10, 22 + index, 12);
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  });
  const transactions = [{date:dates[6],amount:1_270_010},{date:dates[7],amount:50_000}];
  const series = buildCumulativeExpenseSeries(dates, transactions);
  assert.deepEqual(series.cumulativeValues,[0,0,0,0,0,0,1_270_010,1_320_010,1_320_010,1_320_010]);
  const labels = ["۱ آذر","۲ آذر","۳ آذر","۴ آذر","۵ آذر","۶ آذر","۷ آذر","۸ آذر","۹ آذر","۱۰ آذر"];
  const points = series.cumulativeValues.map((value,index)=>pointFor(index,series.dates,value,1_320_010,"rtl",labels[index]));
  const coordinates = points.map(({x,y,label})=>({x:Number(x.toFixed(3)),y:Number(y.toFixed(3)),label}));
  console.log("Azar chart point coordinates (x, y, label):", coordinates);
  assert.deepEqual(coordinates,[
    {x:292,y:168,label:"۱ آذر"},
    {x:261.778,y:168,label:"۲ آذر"},
    {x:231.556,y:168,label:"۳ آذر"},
    {x:201.333,y:168,label:"۴ آذر"},
    {x:171.111,y:168,label:"۵ آذر"},
    {x:140.889,y:168,label:"۶ آذر"},
    {x:110.667,y:21.758,label:"۷ آذر"},
    {x:80.444,y:16,label:"۸ آذر"},
    {x:50.222,y:16,label:"۹ آذر"},
    {x:20,y:16,label:"۱۰ آذر"},
  ]);
  assert.equal(points[0].value,0);
  assert.equal(points[9].value,1_320_010);
  assert.ok(points.every((point,index)=>index===0||point.x<points[index-1].x));
  assert.ok(points.every((point,index)=>index===0||point.y<=points[index-1].y));
  const axisLabels = points.map(point => ({ label: point.label, x: point.x }));
  assert.equal(axisLabels.length, 10);
  assert.deepEqual(axisLabels.map(label => label.x), points.map(point => point.x));
  assert.equal(axisLabels[0].label, "۱ آذر");
  assert.equal(axisLabels[0].x, 292);
  assert.equal(axisLabels[9].label, "۱۰ آذر");
  assert.equal(axisLabels[9].x, 20);
});


test("personal horizontal strips keep edge fades on fixed frames and snap account cards from the start", () => {
  const source = readFileSync(new URL("./../components/NovyraPersonalHome.tsx", import.meta.url), "utf8");
  assert.match(source, /nv-p-account-frame::before/);
  assert.match(source, /nv-p-account-frame::after/);
  assert.match(source, /nv-p-category-frame::before/);
  assert.match(source, /nv-p-category-frame::after/);
  assert.match(source, /nv-p-account-cards>\.nv-p-account-card\{scroll-snap-align:start!important;scroll-snap-stop:always!important;/);
  assert.match(source, /className="nv-p-account-frame"><div className="nv-p-account-cards"/);
  assert.match(source, /className="nv-p-category-frame"><div className="nv-p-category-strip"/);
});

test("account list includes every account referenced by income, expense and transfers", () => {
  const events = [
    {id:"1",kind:"income",amount:100,date:"2026-11-01",account:"بلو بانک"},
    {id:"2",kind:"expense",amount:50,date:"2026-11-02",account:"نقدی"},
    {id:"3",kind:"transfer",amount:25,date:"2026-11-03",fromAccount:"بلو بانک",toAccount:"حساب سوم"},
  ];
  assert.deepEqual(collectAccountNames(events,["بلو بانک"]),["بلو بانک","نقدی","حساب سوم"]);
  const balances=calculateAccountBalances(events,{ "بلو بانک":0,"نقدی":0,"حساب سوم":0 });
  assert.deepEqual(balances,{"بلو بانک":75,"نقدی":-50,"حساب سوم":25});
});

test("deleted accounts are not reintroduced by historical transactions", () => {
  assert.deepEqual(filterDeletedAccountNames(["Cash", "Bank", "Wallet"], ["Bank"]), ["Cash", "Wallet"]);
  assert.deepEqual(filterDeletedAccountNames(["Cash", "Bank"], []), ["Cash", "Bank"]);
});


test("account inventory includes saved detail records and total equals the sum of displayed balances", () => {
  const names = resolveActiveAccountNames([], ["بلو بانک"], ["نقدی", "حساب جاافتاده"], []);
  assert.deepEqual(names, ["بلو بانک", "نقدی", "حساب جاافتاده"]);
  const balances = calculateAccountBalances([], {"بلو بانک":8_091_000,"نقدی":0,"حساب جاافتاده":0});
  const rows = names.map(name=>({name,balance:balances[name]||0}));
  assert.equal(sumAccountBalances(rows),8_091_000);
  assert.equal(sumAccountBalances([{balance:7_680_990},{balance:0}]),7_680_990);
});

test("the 410,010 account difference is exactly a net expense when it is assigned to that account", () => {
  const balances = calculateAccountBalances([{id:"expense-410010",kind:"expense",amount:410_010,account:"بلو بانک"}], {"بلو بانک":8_091_000,"نقدی":0});
  assert.deepEqual(balances,{"بلو بانک":7_680_990,"نقدی":0});
  assert.equal(sumAccountBalances(Object.entries(balances).map(([name,balance])=>({name,balance}))),7_680_990);
});

test("weekly comparison excludes current-week transactions from the previous week and requires previous-week data", () => {
  const events = [
    {id:"previous",kind:"expense",amount:100,date:"2026-11-15",category:"خوراک"},
    {id:"boundary",kind:"expense",amount:200,date:"2026-11-22",category:"خوراک"},
    {id:"current",kind:"expense",amount:300,date:"2026-11-24",category:"خوراک"},
    {id:"future",kind:"expense",amount:900,date:"2026-11-29",category:"خوراک"},
    {id:"transfer",kind:"expense",amount:500,date:"2026-11-23",category:"Transfer"},
  ];
  const result = compareWeeklyExpenses(events,"2026-11-22","2026-11-25");
  assert.deepEqual(result.currentTransactions.map(item=>item.id),["boundary","current"]);
  assert.deepEqual(result.previousTransactions.map(item=>item.id),["previous"]);
  assert.equal(result.currentTotal,500);
  assert.equal(result.previousTotal,100);
  assert.equal(result.changePercent,400);
  const withoutPrevious = compareWeeklyExpenses(events.filter(item=>item.id!=="previous"),"2026-11-22","2026-11-25");
  assert.equal(withoutPrevious.hasPreviousData,false);
  assert.equal(withoutPrevious.changePercent,null);
});

test("account and category horizontal carousels keep end padding and scroll snapping", () => {
  const source = readFileSync(new URL("../components/NovyraPersonalHome.tsx", import.meta.url), "utf8");
  assert.match(source,/\.nv-p-account-cards::after/);
  assert.match(source,/\.nv-p-category-strip::after/);
  assert.match(source,/scroll-snap-type:\s*x mandatory/);
  assert.match(source,/scroll-snap-stop:\s*always/);
  assert.match(source,/scroll-padding-inline:\s*16px/);
  assert.match(source,/mask-image:\s*none!important/);
  assert.ok(source.indexOf("/* Both horizontal finance strips") > source.lastIndexOf("@media"), "carousel contract must apply at every viewport width");
});
