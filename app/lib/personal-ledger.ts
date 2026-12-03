import { calculatePersonalLedger } from "./personal-finance-engine.ts";
export type PersonalAccountType = "bank" | "cash" | "card" | "credit" | "savings" | "wallet" | "other" | "unassigned";
export type PersonalAccount = {
  id: string;
  name: string;
  type: PersonalAccountType;
  currency: string;
  openingBalance: number;
  openingDate: string;
  createdAt: string;
  bankName?: string;
  last4?: string;
};
export type PersonalTransaction = {
  id: string;
  title: string;
  category: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  currency: string;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  note?: string;
};
export function calculateAccountBalances(accounts: PersonalAccount[], items: PersonalTransaction[]): Record<string, number> {
  const transactions = items.filter(item => item.kind === "income" || item.kind === "expense").flatMap(item => {
    if (!item.accountId) return [];
    return [{
      id: item.id,
      accountId: item.accountId,
      type: item.kind as "income" | "expense",
      amount: item.amount,
      category: item.category,
      date: item.date,
      desc: item.note || item.title,
      source: "manual" as const,
      currency: item.currency
    }];
  });
  const transfers = items.filter(item => item.kind === "transfer" && item.fromAccountId && item.toAccountId).map(item => ({
    id: item.id,
    kind: "transfer" as const,
    amount: item.amount,
    date: item.date,
    fromAccountId: item.fromAccountId!,
    toAccountId: item.toAccountId!,
    currency: item.currency
  }));
  return calculatePersonalLedger({
    accounts: accounts.map(account => ({
      id: account.id,
      name: account.name,
      bankName: account.bankName,
      currency: account.currency,
      openingBalance: account.openingBalance,
      createdAt: account.createdAt,
      openingDate: account.openingDate,
      type: account.type,
      last4: account.last4
    })),
    transactions,
    transfers,
    currency: accounts[0]?.currency || "USD",
    asOfDate: new Date().toISOString().slice(0, 10),
    monthStart: new Date().toISOString().slice(0, 8) + "01",
    monthEnd: new Date().toISOString().slice(0, 10)
  }).balances;
}
export function calculatePersonalTotals(items: PersonalTransaction[], currency: string) {
  return items.filter(item => item.currency === currency).reduce((totals, item) => {
    if (item.kind === "income") totals.income += item.amount;
    if (item.kind === "expense") totals.expenses += item.amount;
    if (item.kind === "transfer") totals.transfers += 1;
    return totals;
  }, { income: 0, expenses: 0, transfers: 0 });
}
export function validateTransfer(from: PersonalAccount | undefined, to: PersonalAccount | undefined, amount: number): string | null {
  if (!from || !to) return "حساب مبدأ و مقصد را انتخاب کن.";
  if (from.id === to.id) return "حساب مبدأ و مقصد باید متفاوت باشند.";
  if (from.currency !== to.currency) return "انتقال مستقیم فقط بین حساب‌های هم‌ارز ممکن است؛ تبدیل ارز جداگانه انجام می‌شود.";
  if (!Number.isFinite(amount) || amount <= 0) return "مبلغ انتقال معتبر نیست.";
  return null;
}
