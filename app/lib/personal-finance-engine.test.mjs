import test from "node:test";
import assert from "node:assert/strict";
import {
  toLatinDigits, parseBankSmsDetailed, matchBankSmsAccount,
  calculatePersonalAccountBalances, isDuplicatePersonalTransaction,
  analyzePersonalFinance, classifyPersonalCategory, parseReceiptText, parseNaturalLanguagePersonalTransaction, collectPersonalFinanceChanges
} from "./personal-finance-engine.ts";

test("normalizes Persian and Arabic digits without changing surrounding text", () => {
  assert.equal(toLatinDigits("مبلغ ۱۲۳۴ و ٥٦"), "مبلغ 1234 و 56");
});

test("extracts bank SMS amount, date, bank and masked card suffix", () => {
  const parsed = parseBankSmsDetailed("بانک ملت\nبرداشت مبلغ: ۱,۲۵۰,۰۰۰ ریال\nکارت: ۶۰۳۷-****-****-۱۲۳۴\n۱۴۰۵/۰۹/۱۲");
  assert.ok(parsed);
  assert.equal(parsed.amount, 1250000);
  assert.equal(parsed.type, "expense");
  assert.equal(parsed.bankName, "ملت");
  assert.equal(parsed.cardLast4, "1234");
  assert.equal(parsed.date, "2026-12-03");
});

test("suggests the matching account but does not persist a transaction", () => {
  const parsed = parseBankSmsDetailed("بانک ملت برداشت مبلغ 250000 کارت: 6037-****-****-1234");
  assert.ok(parsed);
  const match = matchBankSmsAccount(parsed, [{id:"a1",name:"حساب ملت",bankName:"ملت",last4:"1234",openingBalance:0,createdAt:"2026-01-01"}]);
  assert.equal(match?.accountId, "a1");
  assert.equal(match?.confidence, "high");
});

test("account balance is opening balance plus linked income minus linked expense", () => {
  const accounts = [
    {id:"a",name:"ملت",openingBalance:1000,createdAt:"2026-01-01",currency:"IRR"},
    {id:"b",name:"نقدی",openingBalance:200,createdAt:"2026-01-01",currency:"IRR"}
  ];
  const transactions = [
    {id:"1",accountId:"a",type:"income",amount:500,category:"حقوق",date:"2026-12-01",source:"manual",currency:"IRR"},
    {id:"2",accountId:"a",type:"expense",amount:125,category:"خوراک",date:"2026-12-02",source:"sms",currency:"IRR"},
    {id:"3",accountId:"b",type:"expense",amount:50,category:"خرید",date:"2026-12-02",source:"manual",currency:"IRR"}
  ];
  assert.deepEqual(calculatePersonalAccountBalances(accounts, transactions), {a:1375,b:150});
});

test("detects duplicates only within the same account and identifies categories", () => {
  const item = {id:"1",accountId:"a",type:"expense",amount:100,date:"2026-12-01",category:"خوراک",desc:"کافه",source:"sms"};
  assert.equal(isDuplicatePersonalTransaction(item, [item]), true);
  assert.equal(isDuplicatePersonalTransaction({...item,accountId:"b"}, [item]), false);
  assert.equal(classifyPersonalCategory("خرید از سوپرمارکت", "expense"), "خوراک");
});

test("analysis produces account-level projections and linked alerts", () => {
  const accounts = [{id:"a",name:"بانک",openingBalance:1000,createdAt:"2026-01-01",currency:"IRR"}];
  const transactions = [
    {id:"1",accountId:"a",type:"income",amount:1000,category:"حقوق",date:"2026-12-01",source:"manual",currency:"IRR",desc:"حقوق"},
    {id:"2",accountId:"a",type:"expense",amount:100,category:"خوراک",date:"2026-12-01",source:"manual",currency:"IRR",desc:"خرید غذا"},
    {id:"3",accountId:"a",type:"expense",amount:900,category:"خرید",date:"2026-12-02",source:"sms",currency:"IRR",desc:"خرید بزرگ"}
  ];
  const result = analyzePersonalFinance({
    accounts, transactions, asOfDate:"2026-12-02", periodStart:"2026-12-01", periodEnd:"2026-12-31",
    commitments:[{id:"c1",title:"قسط",amount:100,dueDate:"2026-12-05",kind:"installment",status:"open",accountId:"a"}],
    savingsGoal:{target:1000,saved:250}
  });
  assert.equal(result.period.income, 1000);
  assert.equal(result.period.expenses, 1000);
  assert.equal(result.accounts[0].balance, 1000);
  assert.equal(result.upcomingCommitments[0].id, "c1");
  assert.equal(result.goal.progressPercent, 25);
  assert.equal(result.forecast.projectedEndingBalances[0].accountId, "a");
  assert.equal(result.unusualExpenses.length, 0, "a single expense per category is not enough evidence for an anomaly");
});

test("receipt extraction reports incomplete fields instead of guessing", () => {
  const parsed = parseReceiptText("فروشگاه نمونه\nتاریخ: 2026/12/02\nجمع کل: ۲۵۰,۰۰۰");
  assert.equal(parsed.merchant, "فروشگاه نمونه");
  assert.equal(parsed.amount, 250000);
  assert.equal(parsed.date, "2026-12-02");
  assert.deepEqual(parsed.missingFields, []);
  const incomplete = parseReceiptText("رسید خرید\nمبلغ نامشخص");
  assert.ok(incomplete.missingFields.includes("amount"));
});

test("natural-language expense extraction normalizes amount and date deterministically", () => {
  const parsed = parseNaturalLanguagePersonalTransaction({text:"امروز ۲۰۰ هزار تومان برای ناهار خرج کردم",accountId:"a",asOfDate:"2026-12-03",currency:"IRR"});
  assert.ok(parsed);
  assert.equal(parsed.type, "expense");
  assert.equal(parsed.amount, 200000);
  assert.equal(parsed.date, "2026-12-03");
  assert.equal(parsed.accountId, "a");
});

test("incremental pulse compares only new, updated and removed transactions", () => {
  const initial = collectPersonalFinanceChanges([{id:"a",updatedAt:"2026-12-01T10:00:00Z"}], null);
  assert.equal(initial.baseline, true);
  const delta = collectPersonalFinanceChanges([
    {id:"a",updatedAt:"2026-12-02T10:00:00Z"},
    {id:"b",updatedAt:"2026-12-02T11:00:00Z"}
  ], initial.nextCursor);
  assert.equal(delta.baseline, false);
  assert.deepEqual(delta.newTransactions.map(item=>item.id), ["b"]);
  assert.deepEqual(delta.updatedTransactions.map(item=>item.id), ["a"]);
});

test("ignores dates when extracting unlabeled SMS and spoken amounts", () => {
  const sms = parseBankSmsDetailed("۱۴۰۵/۰۹/۱۲ بانک ملت برداشت ۱,۲۵۰,۰۰۰ ریال کارت ۶۰۳۷-****-****-۱۲۳۴");
  assert.equal(sms?.amount, 1250000);
  const spoken = parseNaturalLanguagePersonalTransaction({text:"در تاریخ 2026/12/02 برای خرید ۳۵۰ هزار تومان هزینه کردم",accountId:"a",asOfDate:"2026-12-03"});
  assert.equal(spoken?.amount, 350000);
});

test("converts Persian calendar dates to Gregorian ISO ledger dates", () => {
  const parsed = parseBankSmsDetailed("بانک ملت واریز مبلغ ۱۰۰,۰۰۰ تاریخ ۱۴۰۵/۰۹/۱۲");
  assert.equal(parsed?.date, "2026-12-03");
});

test("month comparison follows the selected regional calendar period", () => {
  const result = analyzePersonalFinance({
    accounts:[{id:"a",name:"Bank",openingBalance:1000,createdAt:"2026-01-01",currency:"IRR"}],
    transactions:[
      {id:"old",accountId:"a",type:"expense",amount:100,category:"خوراک",date:"2026-11-10",source:"manual",currency:"IRR"},
      {id:"new",accountId:"a",type:"expense",amount:300,category:"خوراک",date:"2026-12-02",source:"manual",currency:"IRR"}
    ],
    asOfDate:"2026-12-03",periodStart:"2026-11-22",periodEnd:"2026-12-21",currency:"IRR"
  });
  assert.equal(result.monthComparison.currentMonthExpenses,300);
  assert.equal(result.monthComparison.previousMonthExpenses,100);
  assert.equal(result.monthComparison.changePercent,200);
});

test("transfers change each account balance without entering income or expense totals", () => {
  const accounts = [
    {id:"a",name:"Cash",openingBalance:1000,createdAt:"2026-01-01",currency:"IRR"},
    {id:"b",name:"Bank",openingBalance:100,createdAt:"2026-01-01",currency:"IRR"}
  ];
  const transfers = [{id:"move",fromAccountId:"a",toAccountId:"b",amount:300,date:"2026-12-02",currency:"IRR"}];
  assert.deepEqual(calculatePersonalAccountBalances(accounts, [], transfers), {a:700,b:400});
  const result = analyzePersonalFinance({accounts,transactions:[],transfers,asOfDate:"2026-12-03",periodStart:"2026-12-01",periodEnd:"2026-12-31",currency:"IRR"});
  assert.equal(result.period.income,0);
  assert.equal(result.period.expenses,0);
  assert.equal(result.accounts[0].balance,700);
  assert.equal(result.accounts[1].balance,400);
});

test("flags unusually large withdrawals as review prompts, not fraud findings", () => {
  const accounts=[{id:"a",name:"Bank",openingBalance:2000,createdAt:"2026-01-01",currency:"IRR"}];
  const transactions=[
    {id:"1",accountId:"a",type:"expense",amount:100,category:"خوراک",date:"2026-12-01",desc:"ناهار",source:"manual",currency:"IRR"},
    {id:"2",accountId:"a",type:"expense",amount:100,category:"خوراک",date:"2026-12-01",desc:"شام",source:"manual",currency:"IRR"},
    {id:"3",accountId:"a",type:"expense",amount:100,category:"خوراک",date:"2026-12-02",desc:"صبحانه",source:"manual",currency:"IRR"},
    {id:"4",accountId:"a",type:"expense",amount:500,category:"برداشت",date:"2026-12-03",desc:"برداشت ATM",source:"sms",currency:"IRR"}
  ];
  const result=analyzePersonalFinance({accounts,transactions,asOfDate:"2026-12-03",periodStart:"2026-12-01",periodEnd:"2026-12-31",currency:"IRR"});
  assert.equal(result.suspiciousWithdrawals.length,1);
  assert.equal(result.suspiciousWithdrawals[0].transactionId,"4");
});

test("receivables increase and debts reduce the correct account forecast", () => {
  const result=analyzePersonalFinance({
    accounts:[{id:"a",name:"Bank",openingBalance:1000,createdAt:"2026-01-01",currency:"IRR"}],
    transactions:[{id:"expense",accountId:"a",type:"expense",amount:100,category:"خوراک",date:"2026-12-03",source:"manual",currency:"IRR"}],
    commitments:[
      {id:"debt",title:"بدهی",amount:100,dueDate:"2026-12-03",kind:"debt",status:"open",accountId:"a"},
      {id:"claim",title:"طلب",amount:200,dueDate:"2026-12-03",kind:"receivable",status:"open",accountId:"a"}
    ],
    asOfDate:"2026-12-03",periodStart:"2026-12-01",periodEnd:"2026-12-03",currency:"IRR"
  });
  assert.equal(result.forecast.projectedEndingBalances[0].upcomingCommitments,100);
  assert.equal(result.forecast.projectedEndingBalances[0].upcomingReceivables,200);
  assert.equal(result.forecast.projectedEndingBalances[0].projectedEndingBalance,1000);
});
