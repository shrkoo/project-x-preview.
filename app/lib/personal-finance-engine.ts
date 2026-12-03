export type PersonalFinanceSource = "manual" | "sms" | "voice" | "photo";
export type PersonalLedgerAccount = {
  id: string;
  name: string;
  bankName?: string;
  openingBalance: number;
  createdAt: string;
  currency?: string;
  openingDate?: string;
  type?: "bank" | "cash" | "card" | "credit" | "savings" | "wallet" | "other";
  last4?: string;
};
export type PersonalLedgerTransaction = {
  id: string;
  accountId: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  date: string;
  desc?: string;
  source: PersonalFinanceSource;
  currency?: string;
  fingerprint?: string;
};
export type PersonalLedgerTransfer = { id: string; fromAccountId: string; toAccountId: string; amount: number; date: string; currency?: string };
export type PersonalCommitment = {
  id: string;
  title: string;
  amount: number;
  dueDate: string;
  kind?: "bill" | "installment" | "debt" | "receivable" | "subscription";
  category?: string;
  status: "open" | "paid";
  accountId?: string;
};
export type BankSmsExtraction = {
  amount: number | null;
  date: string | null;
  bankName: string | null;
  cardLast4: string | null;
  type: "income" | "expense" | null;
  normalizedText: string;
  fingerprint: string;
};
export type BankSmsAccountMatch = { accountId: string; accountName: string; confidence: "high" | "medium"; reason: "card_last4" | "bank_name" };

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export function toLatinDigits(value: unknown): string {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, digit => {
    const p = PERSIAN_DIGITS.indexOf(digit);
    return String(p >= 0 ? p : ARABIC_DIGITS.indexOf(digit));
  });
}
const clean = (value: string) => toLatinDigits(value).normalize("NFKC").replace(/[\u200c\u200f\u202a-\u202e]/g, "");
const validDate = (value: string) => {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
};
function jalaliToGregorian(jy: number, jm: number, jd: number): string | null {
  if (jy < 1200 || jy > 1500 || jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
  const year = jy + 1595;
  let days = -355668 + 365 * year + Math.floor(year / 33) * 8 + Math.floor(((year % 33) + 3) / 4) + jd;
  days += jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186;
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) { gy += 100 * Math.floor(--days / 36524); days %= 36524; if (days >= 365) days++; }
  gy += 4 * Math.floor(days / 1461); days %= 1461;
  if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const monthDays = [0,31,((gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0) ? 29 : 28,31,30,31,30,31,31,30,31,30,31];
  let gm = 1;
  while (gm <= 12 && gd > monthDays[gm]) { gd -= monthDays[gm]; gm++; }
  const candidate = `${gy}-${String(gm).padStart(2,"0")}-${String(gd).padStart(2,"0")}`;
  return validDate(candidate) ? candidate : null;
}
const dateFrom = (text: string): string | null => {
  const match = text.match(/(?:^|\D)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\D|$)/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (year >= 1200 && year <= 1500) return jalaliToGregorian(year, month, day);
  const candidate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return year >= 1900 && year <= 2200 && validDate(candidate) ? candidate : null;
};
const BANKS: Array<[string, string[]]> = [
  ["ملت", ["بانک ملت", "ملت", "mellat"]], ["ملی", ["بانک ملی", "ملی", "melli", "bank melli"]],
  ["صادرات", ["بانک صادرات", "صادرات", "saderat"]], ["تجارت", ["بانک تجارت", "تجارت", "tejarat"]],
  ["سامان", ["بانک سامان", "سامان", "saman"]], ["پاسارگاد", ["بانک پاسارگاد", "پاسارگاد", "pasargad"]],
  ["پارسیان", ["بانک پارسیان", "پارسیان", "parsian"]], ["کشاورزی", ["بانک کشاورزی", "کشاورزی", "keshavarzi"]],
  ["رفاه", ["بانک رفاه", "رفاه", "refah"]], ["آینده", ["بانک آینده", "آینده", "ayandeh"]],
  ["شهر", ["بانک شهر", "شهر", "shahr"]], ["سپه", ["بانک سپه", "سپه", "sepah"]],
  ["مسکن", ["بانک مسکن", "مسکن", "maskan"]], ["اقتصاد نوین", ["اقتصاد نوین", "eghtesad novin"]],
  ["بلوبانک", ["بلوبانک", "blu bank"]], ["رسالت", ["بانک رسالت", "رسالت", "resalat"]],
  ["سینا", ["بانک سینا", "سینا", "sina"]], ["دی", ["بانک دی", "bank day"]]
];
const normalizeToken = (value: string) => clean(value).toLocaleLowerCase().replace(/[\s‌_-]+/g, "");
function amountFrom(text: string): number | null {
  const labelled = text.match(/(?:مبلغ|به مبلغ|amount|amt)\s*[:：=]?\s*([0-9][0-9,٬،.\s]*)/i);
  const withoutDates = text.replace(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, " ");
  const candidates = labelled ? [labelled[1]] : [...withoutDates.matchAll(/(?:^|\D)([0-9][0-9,٬،.]{2,})(?:\D|$)/g)].map(m => m[1]);
  const values = candidates.map(raw => Number(raw.replace(/[\s,٬،.]/g, ""))).filter(n => Number.isSafeInteger(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER);
  return values.length ? values[0] : null;
}
export function parseBankSmsDetailed(raw: string): BankSmsExtraction | null {
  const normalizedText = clean(raw).replace(/[،٬]/g, ",");
  if (!normalizedText.trim()) return null;
  const income = /(واریز|دریافت|وصول|بستانکار|واریز به|deposit|credited|received|credit)/i.test(normalizedText);
  const expense = /(برداشت|خرید|پرداخت|انتقال|بدهکار|کسر|withdraw|debit|purchase|payment)/i.test(normalizedText);
  const type = income === expense ? null : income ? "income" : "expense";
  const amount = amountFrom(normalizedText);
  const date = dateFrom(normalizedText);
  const bank = BANKS.find(([, aliases]) => aliases.some(alias => normalizeToken(normalizedText).includes(normalizeToken(alias))));
  const cardText = normalizedText.replace(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, " ");
  const cardSection = cardText.match(/(?:کارت|card)[^\d]{0,12}([0-9*Xx -]{8,28})/i);
  const cardDigits = (cardSection?.[1] || "").replace(/\D/g, "");
  const cardLast4 = cardDigits.length >= 4 ? cardDigits.slice(-4) : null;
  const fingerprint = [type || "unknown", amount ?? "", date || "", bank?.[0] || "", cardLast4 || "", normalizeToken(normalizedText).slice(0, 180)].join("|");
  return { amount, date, bankName: bank?.[0] || null, cardLast4, type, normalizedText, fingerprint };
}
export function matchBankSmsAccount(parsed: BankSmsExtraction, accounts: PersonalLedgerAccount[]): BankSmsAccountMatch | null {
  if (parsed.cardLast4) {
    const match = accounts.find(account => String(account.last4 || "").replace(/\D/g, "").slice(-4) === parsed.cardLast4);
    if (match) return { accountId: match.id, accountName: match.name, confidence: "high", reason: "card_last4" };
  }
  if (parsed.bankName) {
    const match = accounts.find(account => normalizeToken(account.bankName || account.name).includes(normalizeToken(parsed.bankName!)) || normalizeToken(parsed.bankName!).includes(normalizeToken(account.bankName || account.name)));
    if (match) return { accountId: match.id, accountName: match.name, confidence: "medium", reason: "bank_name" };
  }
  return null;
}
export function isDuplicatePersonalTransaction(candidate: Pick<PersonalLedgerTransaction, "accountId" | "type" | "amount" | "date" | "category" | "desc">, existing: PersonalLedgerTransaction[]): boolean {
  const title = normalizeToken(candidate.desc || candidate.category);
  return existing.some(item => item.accountId === candidate.accountId && item.type === candidate.type && item.amount === candidate.amount && item.date === candidate.date && normalizeToken(item.desc || item.category) === title);
}
export function calculatePersonalAccountBalances(accounts: PersonalLedgerAccount[], transactions: PersonalLedgerTransaction[], transfers: PersonalLedgerTransfer[] = []): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const account of accounts) {
    let balance = Number.isFinite(account.openingBalance) ? account.openingBalance : 0;
    for (const tx of transactions) {
      if (tx.accountId !== account.id || (account.currency && tx.currency && tx.currency !== account.currency)) continue;
      if (!Number.isFinite(tx.amount) || tx.amount <= 0) continue;
      if (tx.type === "income") balance += tx.amount;
      else balance -= tx.amount;
    }
    for (const transfer of transfers) {
      if (!Number.isFinite(transfer.amount) || transfer.amount <= 0 || (account.currency && transfer.currency && transfer.currency !== account.currency)) continue;
      if (transfer.fromAccountId === account.id) balance -= transfer.amount;
      if (transfer.toAccountId === account.id) balance += transfer.amount;
    }
    balances[account.id] = Math.round((balance + Number.EPSILON) * 100) / 100;
  }
  return balances;
}
const DAY = 86_400_000;
const parseIsoDate = (value: string) => {
  if (!validDate(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
};
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const median = (values: number[]) => {
  const sorted = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
export function classifyPersonalCategory(title: string, kind: "income" | "expense"): string {
  const value = normalizeToken(title);
  const rules: Array<[RegExp, string]> = kind === "income"
    ? [[/salary|حقوق|دستمزد|payroll/, "حقوق"], [/rent|اجاره.*دریافت|کرایه.*دریافت/, "اجاره دریافتی"], [/interest|سودبانکی|بهره/, "سود بانکی"], [/refund|بازگشت|استرداد/, "بازپرداخت"]]
    : [[/food|restaurant|cafe|grocery|سوپر|خوار|رستوران|کافه|نانوایی|ناهار|شام|صبحانه|غذا/, "خوراک"], [/taxi|uber|snapp|تاکسی|بنزین|سوخت|مترو|اتوبوس/, "حمل‌ونقل"], [/rent|اجاره|مسکن/, "خانه"], [/doctor|pharmacy|دارو|درمان|پزشک|بیمارستان/, "سلامت"], [/internet|mobile|شارژ|قبض|آب|برق|گاز/, "قبض"], [/school|university|آموزش|مدرسه|دانشگاه/, "آموزش"], [/subscription|اشتراک|netflix|spotify|سرویس ماهانه/, "اشتراک"], [/installment|قسط|وام/, "قسط"], [/shopping|خرید|پوشاک|لباس/, "خرید"]];
  return rules.find(([pattern]) => pattern.test(value))?.[1] || "سایر";
}
const classifyCommitmentKind = (item: PersonalCommitment): "bill" | "installment" | "debt" | "receivable" | "subscription" => {
  if (item.kind) return item.kind;
  const value = normalizeToken((item.title || "") + " " + (item.category || ""));
  if (/قسط|installment|loanpayment/.test(value)) return "installment";
  if (/بدهی|قرض|وام|debt|loan/.test(value)) return "debt";
  if (/طلب|دریافتنی|receivable|owedtome/.test(value)) return "receivable";
  if (/اشتراک|subscription|netflix|spotify/.test(value)) return "subscription";
  return "bill";
};
export type PersonalFinanceAnalysisInput = {
  accounts: PersonalLedgerAccount[];
  transactions: PersonalLedgerTransaction[];
  transfers?: PersonalLedgerTransfer[];
  commitments?: PersonalCommitment[];
  asOfDate: string;
  periodStart: string;
  periodEnd: string;
  savingsGoal?: { target: number; saved: number; dueDate?: string } | null;
  lowBalanceThreshold?: number;
  currency?: string;
};
export function analyzePersonalFinance(input: PersonalFinanceAnalysisInput) {
  const asOf = parseIsoDate(input.asOfDate);
  const start = parseIsoDate(input.periodStart);
  const end = parseIsoDate(input.periodEnd);
  const validTransactions = input.transactions.filter(tx => parseIsoDate(tx.date) && Number.isFinite(tx.amount) && tx.amount > 0 && input.accounts.some(account => account.id === tx.accountId) && (!input.currency || !tx.currency || tx.currency === input.currency));
  const current = validTransactions.filter(tx => tx.date >= input.periodStart && tx.date <= input.asOfDate);
  const todayExpense = current.filter(tx => tx.date === input.asOfDate && tx.type === "expense").reduce((sum, tx) => sum + tx.amount, 0);
  const priorDaily = current.filter(tx => tx.date < input.asOfDate && tx.type === "expense");
  const dailyTotals = new Map<string, number>();
  for (const tx of priorDaily) dailyTotals.set(tx.date, (dailyTotals.get(tx.date) || 0) + tx.amount);
  const priorAverage = dailyTotals.size ? [...dailyTotals.values()].reduce((a, b) => a + b, 0) / dailyTotals.size : null;
  const validTransfers = (input.transfers || []).filter(item => item && item.fromAccountId && item.toAccountId && Number.isFinite(item.amount) && item.amount > 0 && parseIsoDate(item.date) && input.accounts.some(account => account.id === item.fromAccountId) && input.accounts.some(account => account.id === item.toAccountId) && (!input.currency || !item.currency || item.currency === input.currency));
  const balances = calculatePersonalAccountBalances(input.accounts, validTransactions, validTransfers);
  const income = current.filter(tx => tx.type === "income").reduce((sum, tx) => sum + tx.amount, 0);
  const expenses = current.filter(tx => tx.type === "expense").reduce((sum, tx) => sum + tx.amount, 0);
  const categoryTotals = new Map<string, number>();
  for (const tx of current.filter(tx => tx.type === "expense")) categoryTotals.set(tx.category, (categoryTotals.get(tx.category) || 0) + tx.amount);
  const topCategory = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1])[0] || null;
  const unusualExpenses = current.filter(tx => tx.type === "expense").flatMap(tx => {
    const baseline = median(current.filter(other => other.type === "expense" && other.category === tx.category && other.id !== tx.id).map(other => other.amount));
    return baseline > 0 && tx.amount >= baseline * 3 ? [{ transactionId: tx.id, date: tx.date, amount: tx.amount, category: tx.category, baseline, multiple: Math.round(tx.amount / baseline * 10) / 10 }] : [];
  });
  const commitments = (input.commitments || []).filter(item => item.status === "open" && item.dueDate >= input.asOfDate && item.dueDate <= input.periodEnd);
  const upcoming = commitments.filter(item => item.dueDate <= dayKey(new Date((asOf?.getTime() || Date.now()) + 7 * DAY)));
  const totalBalanceByAccount = input.accounts.map(account => ({ accountId: account.id, name: account.name, balance: balances[account.id] || 0, currency: account.currency || "" }));
  const incomeByTitle = new Map<string, PersonalLedgerTransaction[]>();
  const expenseByTitle = new Map<string, PersonalLedgerTransaction[]>();
  for (const tx of validTransactions) {
    const map = tx.type === "income" ? incomeByTitle : expenseByTitle;
    const key = normalizeToken(tx.desc || tx.category);
    if (key) { const list = map.get(key) || []; list.push(tx); map.set(key, list); }
  }
  const recurring = (map: Map<string, PersonalLedgerTransaction[]>) => [...map.values()].flatMap(list => {
    if (list.length < 3) return [];
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const gaps = sorted.slice(1).map((item, index) => (parseIsoDate(item.date)!.getTime() - parseIsoDate(sorted[index].date)!.getTime()) / DAY);
    const typical = median(gaps);
    if (typical < 6 || typical > 40) return [];
    return [{ transactionIds: sorted.map(item => item.id), category: sorted[0].category, title: sorted[0].desc || sorted[0].category, typicalDays: Math.round(typical), typicalAmount: median(sorted.map(item => item.amount)), estimatedMonthly: Math.round(median(sorted.map(item => item.amount)) * 30 / typical) }];
  });
  const recurringIncome = recurring(incomeByTitle);
  const fixedExpenses = recurring(expenseByTitle);
  const expenseMedian = median(current.filter(tx => tx.type === "expense").map(tx => tx.amount));
  const suspiciousWithdrawals = current.filter(tx => tx.type === "expense" && /(برداشت|withdrawal|withdraw|\batm\b|cashout)/i.test(tx.desc || "") && expenseMedian > 0 && tx.amount >= expenseMedian * 3).map(tx => ({ transactionId: tx.id, date: tx.date, amount: tx.amount, category: tx.category, baseline: expenseMedian, multiple: Math.round(tx.amount / expenseMedian * 10) / 10 }));
  const duplicateIds = new Set<string>();
  for (let i = 0; i < validTransactions.length; i++) for (let j = i + 1; j < validTransactions.length; j++) {
    const a = validTransactions[i], b = validTransactions[j];
    if (a.accountId === b.accountId && a.type === b.type && a.date === b.date && a.amount === b.amount && normalizeToken(a.desc || a.category) === normalizeToken(b.desc || b.category)) duplicateIds.add(b.id);
  }
  const duplicateTransactions = validTransactions.filter(tx => duplicateIds.has(tx.id)).map(tx => ({ transactionId: tx.id, amount: tx.amount, date: tx.date, accountId: tx.accountId }));
  const daysElapsed = asOf && start ? Math.max(1, Math.floor((asOf.getTime() - start.getTime()) / DAY) + 1) : 0;
  const daysRemaining = asOf && end ? Math.max(0, Math.floor((end.getTime() - asOf.getTime()) / DAY)) : 0;
  const expenseCount = current.filter(tx => tx.type === "expense").length;
  const incomeCount = current.filter(tx => tx.type === "income").length;
  const dailyAverage = daysElapsed && expenseCount > 0 ? expenses / daysElapsed : null;
  const forecastExpenses = dailyAverage === null ? null : Math.round((expenses + dailyAverage * daysRemaining) * 100) / 100;
  const projectedEndingBalances = input.accounts.map(account => {
    const accountTransactions = current.filter(tx => tx.accountId === account.id);
    const accountExpenses = accountTransactions.filter(tx => tx.type === "expense").reduce((sum, tx) => sum + tx.amount, 0);
    const accountRecurringIncome = recurringIncome.filter(pattern => pattern.transactionIds.some(id => validTransactions.find(tx => tx.id === id)?.accountId === account.id)).reduce((sum, pattern) => sum + pattern.estimatedMonthly, 0);
    const accountExpenseCount = accountTransactions.filter(tx => tx.type === "expense").length;
    const accountDailyExpense = daysElapsed && accountExpenseCount > 0 ? accountExpenses / daysElapsed : null;
    const remainingExpense = accountDailyExpense === null ? null : accountDailyExpense * daysRemaining;
    const accountCommitments = commitments.filter(item => item.accountId === account.id);
    const duePayments = accountCommitments.filter(item => classifyCommitmentKind(item) !== "receivable").reduce((sum, item) => sum + item.amount, 0);
    const dueReceivables = accountCommitments.filter(item => classifyCommitmentKind(item) === "receivable").reduce((sum, item) => sum + item.amount, 0);
    return { accountId: account.id, name: account.name, currency: account.currency || "", currentBalance: balances[account.id] || 0, projectedIncome: accountRecurringIncome, estimatedRemainingExpenses: remainingExpense === null ? null : Math.round(remainingExpense * 100) / 100, upcomingCommitments: duePayments, upcomingReceivables: dueReceivables, projectedEndingBalance: remainingExpense === null ? null : Math.round(((balances[account.id] || 0) + accountRecurringIncome + dueReceivables - remainingExpense - duePayments) * 100) / 100 };
  });
  const periodDays = start && end ? Math.max(1, Math.floor((end.getTime() - start.getTime()) / DAY) + 1) : 30;
  const comparableDays = Math.min(periodDays, Math.max(1, daysElapsed || periodDays));
  const previousPeriodEndDate = start ? new Date(start.getTime() - DAY) : null;
  const previousPeriodStartDate = previousPeriodEndDate ? new Date(previousPeriodEndDate.getTime() - (comparableDays - 1) * DAY) : null;
  const previousPeriodStart = previousPeriodStartDate ? dayKey(previousPeriodStartDate) : "";
  const previousPeriodEnd = previousPeriodEndDate ? dayKey(previousPeriodEndDate) : "";
  const currentMonthExpenses = validTransactions.filter(tx => tx.type === "expense" && tx.date >= input.periodStart && tx.date <= input.asOfDate).reduce((sum, tx) => sum + tx.amount, 0);
  const previousMonthExpenses = validTransactions.filter(tx => tx.type === "expense" && tx.date >= previousPeriodStart && tx.date <= previousPeriodEnd).reduce((sum, tx) => sum + tx.amount, 0);
  const monthChangePercent = previousMonthExpenses > 0 ? Math.round((currentMonthExpenses - previousMonthExpenses) / previousMonthExpenses * 1000) / 10 : null;
  const detectedSubscriptions = fixedExpenses.filter(pattern => pattern.category === "اشتراک" || /اشتراک|subscription|netflix|spotify|stream|سرویس/.test(normalizeToken(pattern.title)));
  const lowBalanceThreshold = Math.max(0, Number(input.lowBalanceThreshold) || 0);
  const lowBalanceAlerts = totalBalanceByAccount.filter(account => account.balance < lowBalanceThreshold && lowBalanceThreshold > 0).map(account => ({ ...account, threshold: lowBalanceThreshold }));
  const savingsCapacity = incomeCount > 0 && expenseCount > 0 ? Math.max(0, income - expenses) : null;
  const goal = input.savingsGoal && input.savingsGoal.target > 0 ? { ...input.savingsGoal, progressPercent: Math.min(100, Math.round(input.savingsGoal.saved / input.savingsGoal.target * 1000) / 10), remaining: Math.max(0, input.savingsGoal.target - input.savingsGoal.saved) } : null;
  const monthlySavingCapacity = savingsCapacity !== null && daysElapsed > 0 ? Math.round(savingsCapacity * 30 / daysElapsed) : null;
  const savingPlan = goal ? (() => {
    const monthlyRequired = goal.remaining > 0 && goal.dueDate ? Math.ceil(goal.remaining / Math.max(1, Math.ceil((new Date(goal.dueDate + "T12:00:00Z").getTime() - (asOf?.getTime() || Date.now())) / (30 * DAY)))) : null;
    return { target: goal.target, saved: goal.saved, remaining: goal.remaining, progressPercent: goal.progressPercent, monthlyRequired, monthlyCapacity: monthlySavingCapacity, recommendedMonthlySaving: monthlyRequired === null ? monthlySavingCapacity : monthlySavingCapacity === null ? null : Math.min(monthlySavingCapacity, monthlyRequired), capacityGap: monthlyRequired === null || monthlySavingCapacity === null ? null : Math.max(0, monthlyRequired - monthlySavingCapacity), status: monthlySavingCapacity === null ? "insufficient-data" as const : monthlyRequired === null ? "flexible" as const : monthlySavingCapacity >= monthlyRequired ? "on-track" as const : "adjustment-needed" as const };
  })() : null;
  return {
    coverage: { transactionCount: validTransactions.length, accountCount: input.accounts.length, hasCurrentData: current.length > 0 },
    today: { expense: todayExpense, previousActiveDayAverage: priorAverage, versusAverage: priorAverage === null ? null : todayExpense - priorAverage },
    period: { income, expenses, net: income - expenses, topCategory },
    accounts: totalBalanceByAccount,
    upcomingCommitments: upcoming.map(item => ({ id: item.id, title: item.title, amount: item.amount, dueDate: item.dueDate, kind: classifyCommitmentKind(item), accountId: item.accountId || null })),
    unusualExpenses,
    suspiciousWithdrawals,
    recurringIncome,
    fixedExpenses,
    detectedSubscriptions,
    duplicateTransactions,
    monthComparison: { currentMonthExpenses, previousMonthExpenses, changePercent: monthChangePercent },
    forecast: { projectedPeriodExpenses: forecastExpenses, projectedEndingBalances, daysRemaining, estimated: true },
    lowBalanceAlerts,
    savingsCapacity,
    goal,
    savingPlan
  };
}

export type ReceiptTextExtraction = {
  merchant: string | null;
  amount: number | null;
  date: string | null;
  description: string | null;
  missingFields: Array<"merchant" | "amount" | "date">;
};
export function parseReceiptText(raw: string): ReceiptTextExtraction {
  const text = clean(raw).replace(/[،٬]/g, ",");
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const merchant = lines.find(line => !/(\d{3,}|تاریخ|date|فاکتور|رسید|invoice|receipt|مبلغ|total|جمع کل)/i.test(line))?.slice(0, 80) || null;
  const amountMatch = text.match(/(?:مبلغ قابل پرداخت|قابل پرداخت|جمع کل|مبلغ کل|مبلغ|total due|grand total|total|amount due)\s*[:：=]?\s*([0-9][0-9,٬،.\s]*)/i);
  const amount = amountMatch ? Number(amountMatch[1].replace(/[\s,٬،.]/g, "")) : null;
  const date = dateFrom(text);
  const description = lines.slice(1, 4).join(" ").slice(0, 180) || null;
  const safeAmount = amount !== null && Number.isSafeInteger(amount) && amount > 0 ? amount : null;
  const missingFields: ReceiptTextExtraction["missingFields"] = [];
  if (!merchant) missingFields.push("merchant");
  if (!safeAmount) missingFields.push("amount");
  if (!date) missingFields.push("date");
  return { merchant, amount: safeAmount, date, description, missingFields };
}
export function parseNaturalLanguagePersonalTransaction(input: {
  text: string;
  accountId: string;
  asOfDate: string;
  currency?: string;
}): Omit<PersonalLedgerTransaction, "id" | "source"> | null {
  const text = clean(input.text);
  if (!input.accountId || !validDate(input.asOfDate)) return null;
  const kind: "income" | "expense" | null = /(حقوق|درآمد|واریز|دریافت|گرفتم|وصول|salary|income|received)/i.test(text) ? "income"
    : /(خرج|هزینه|خرید|پرداخت|برداشت|دادم|پرداختم|expense|spent|paid)/i.test(text) ? "expense" : null;
  if (!kind) return null;
  const withoutDates = text.replace(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, " ");
  const amountMatch = withoutDates.match(/([0-9][0-9,٬،.]*)(?:\s*(هزار|میلیون|میلیارد|thousand|million|billion))?/i);
  if (!amountMatch) return null;
  let amount = Number(amountMatch[1].replace(/[٬،,]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, ""));
  const unit = String(amountMatch[2] || "").toLowerCase();
  if (/هزار|thousand/.test(unit)) amount *= 1_000;
  else if (/میلیون|million/.test(unit)) amount *= 1_000_000;
  else if (/میلیارد|billion/.test(unit)) amount *= 1_000_000_000;
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  let date = dateFrom(text) || input.asOfDate;
  if (/دیروز|yesterday/i.test(text)) {
    const previous = parseIsoDate(input.asOfDate)!;
    previous.setUTCDate(previous.getUTCDate() - 1);
    date = dayKey(previous);
  }
  const title = text.replace(amountMatch[0], "").replace(/امروز|دیروز|today|yesterday|امروز|دیروز/g, "").trim().slice(0, 100);
  return { accountId: input.accountId, type: kind, amount, category: classifyPersonalCategory(title, kind), date, desc: title || "تراکنش شخصی", currency: input.currency };
}

export type PersonalFinancePulseCursor = { version: 1; initialized: true; transactions: Record<string, string> };
export function collectPersonalFinanceChanges(
  transactions: Array<{ id: string; updatedAt?: string; date?: string; amount?: number; type?: "income" | "expense" | "transfer"; category?: string }>,
  previous: PersonalFinancePulseCursor | null
) {
  const current = new Map(transactions.filter(item => item && item.id).map(item => [item.id, String(item.updatedAt || item.date || "")]));
  if (!previous?.initialized || previous.version !== 1) {
    return { baseline: true, newTransactions: [] as typeof transactions, updatedTransactions: [] as typeof transactions, removedTransactionIds: [] as string[], nextCursor: { version: 1 as const, initialized: true as const, transactions: Object.fromEntries([...current.entries()].slice(-2000)) } };
  }
  const newTransactions = transactions.filter(item => item?.id && !(item.id in previous.transactions));
  const updatedTransactions = transactions.filter(item => item?.id && item.id in previous.transactions && current.get(item.id) !== previous.transactions[item.id]);
  const removedTransactionIds = Object.keys(previous.transactions).filter(id => !current.has(id));
  return {
    baseline: false,
    newTransactions,
    updatedTransactions,
    removedTransactionIds,
    nextCursor: { version: 1 as const, initialized: true as const, transactions: Object.fromEntries([...current.entries()].slice(-2000)) }
  };
}
export const PERSONAL_FINANCE_FEATURES = {
  automaticCategories: true,
  unusualExpenseDetection: true,
  monthOverMonthComparison: true,
  topSpendingCategory: true,
  recurringIncomeDetection: true,
  fixedExpenseDetection: true,
  monthEndBalanceForecast: true,
  remainingExpenseEstimate: true,
  lowBalanceAlerts: true,
  savingsCapacity: true,
  savingsGoalProgress: true,
  duplicatePaymentDetection: true,
  billInstallmentDebtReminders: true,
  suspiciousWithdrawalReview: true,
  savingsCoach: true,
  voiceEntry: true,
  receiptOcr: true
} as const;
export const PERSONAL_FINANCE_PREMIUM = {
  deepAnalysis: true,
  forecasts: true,
  personalReports: true,
  advancedVoice: true
} as const;
