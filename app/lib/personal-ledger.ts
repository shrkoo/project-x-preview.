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
  const result: Record<string, number> = {};
  for (const account of accounts) {
    const opening = Number(account.openingBalance);
    let balance = Number.isFinite(opening) ? opening : 0;
    for (const item of items) {
      if (item.currency !== account.currency || item.date < account.openingDate) continue;
      const amount = Number(item.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      if (item.kind === "income" && item.accountId === account.id) balance += amount;
      if (item.kind === "expense" && item.accountId === account.id) balance -= amount;
      if (item.kind === "transfer" && item.fromAccountId === account.id) balance -= amount;
      if (item.kind === "transfer" && item.toAccountId === account.id) balance += amount;
    }
    result[account.id] = Math.round(balance * 100) / 100;
  }
  return result;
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
