import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzePersonalFinance, buildPersonalFinanceInsights, calculateAccountBalance, calculatePersonalTotals,
  createLocalSyncAdapter, guessAccount, isDuplicateTransaction, parseBankSms, toLatinDigits
} from "./personal-finance.ts";

const account = { id: "a1", name: "حساب ملت", bankName: "بانک ملت", openingBalance: 1000000, createdAt: "2026-01-01", cardLast4: "1234" };

test("normalizes Persian and Arabic digits silently", () => {
  assert.equal(toLatinDigits("۱۲۳۴۵۶۷۸۹۰ ٠١٢٣"), "1234567890 0123");
});

test("parses Persian bank SMS and suggests a matching account", () => {
  const parsed = parseBankSms("بانک ملت\nبرداشت مبلغ: ۲۵۰,۰۰۰ ریال\nکارت: ****1234\nتاریخ: ۱۴۰۵/۰۹/۱۲");
  assert.equal(parsed.amount, 250000);
  assert.equal(parsed.type, "expense");
  assert.equal(parsed.bankName, "بانک ملت");
  assert.equal(parsed.cardLast4, "1234");
  assert.equal(parsed.date, "2026-12-03");
  assert.equal(guessAccount([account], parsed)?.id, "a1");
  const masked = parseBankSms("بانک ملت\\nبرداشت: ۲۵۰,۰۰۰\\nکارت: ۶۰۳۷-****-****-۱۲۳۴\\nتاریخ: ۱۴۰۵/۰۹/۱۲");
  assert.equal(masked.cardLast4, "1234");
  assert.equal(masked.amount, 250000);
  assert.equal(masked.date, "2026-12-03");
});

test("account balances are opening balance plus own income minus own expenses", () => {
  const tx = [
    { id: "1", accountId: "a1", type: "income", amount: 500000, category: "salary", date: "2026-01-02", desc: "pay", source: "manual" },
    { id: "2", accountId: "a1", type: "expense", amount: 200000, category: "food", date: "2026-01-03", desc: "lunch", source: "manual" },
    { id: "3", accountId: "other", type: "income", amount: 900000, category: "salary", date: "2026-01-03", desc: "other", source: "manual" }
  ];
  assert.equal(calculateAccountBalance(account, tx), 1300000);
  assert.deepEqual(calculatePersonalTotals(tx), { income: 1400000, expense: 200000 });
});

test("duplicate detection uses account, type, amount, date and description", () => {
  const tx = { id: "1", accountId: "a1", type: "expense", amount: 2000, category: "food", date: "2026-01-03", desc: "Lunch", source: "sms" };
  assert.equal(isDuplicateTransaction({ ...tx, id: "2", desc: " lunch " }, [tx]), true);
});

test("personal pulse uses recorded transactions and account opening balances", () => {
  const tx = [{ id: "1", accountId: "a1", type: "expense", amount: 100, category: "food", date: "2026-12-03", desc: "meal", source: "manual" }];
  const pulse = analyzePersonalFinance([account], tx, "2026-12-03");
  assert.equal(pulse.todayExpense, 100);
  assert.equal(pulse.balances[0].balance, 999900);
});

test("backup import rejects unrelated or unsupported data", () => {
  const storage = { getItem: () => null, setItem: () => undefined };
  const adapter = createLocalSyncAdapter(storage, "finance");
  const backup = adapter.export({ accounts: [account], transactions: [] });
  assert.deepEqual(adapter.import(backup).accounts, [account]);
  assert.throws(() => adapter.import("{\"data\":{}}"), /invalid_backup/);
});

test("personal insights compare months, identify recurring patterns and forecast balances deterministically", () => {
  const records = [
    { id: "a", accountId: "a1", type: "income", amount: 2000000, category: "salary", date: "2026-11-01", desc: "Salary", source: "manual" },
    { id: "b", accountId: "a1", type: "income", amount: 2000000, category: "salary", date: "2026-12-01", desc: "Salary", source: "manual" },
    { id: "c", accountId: "a1", type: "expense", amount: 300000, category: "subscriptions", date: "2026-11-05", desc: "Music subscription", source: "manual" },
    { id: "d", accountId: "a1", type: "expense", amount: 300000, category: "subscriptions", date: "2026-12-02", desc: "Music subscription", source: "manual" }
  ];
  const result = buildPersonalFinanceInsights([account], records, "2026-12-03");
  assert.equal(result.monthIncome, 2000000);
  assert.equal(result.monthExpense, 300000);
  assert.equal(result.recurringIncome.length, 1);
  assert.equal(result.subscriptions.length, 1);
  assert.equal(result.estimatedRemainingExpense, 2800000);
});
