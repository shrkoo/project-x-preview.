export type FinanceEvent = { id: string; kind: "income" | "expense" | "transfer"; amount: number; category?: string; account?: string; fromAccount?: string; toAccount?: string };

const dateParts = (date: Date) => ({year:date.getFullYear(),month:date.getMonth()+1,day:date.getDate()});

export function localDateKey(date: Date = new Date()): string {
  const {year,month,day}=dateParts(date);
  return `${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
}
export function localDateOffset(offset:number,now:Date=new Date()):string {
  const shifted=new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset,12);
  return localDateKey(shifted);
}

export type RecurrenceFrequency = "daily" | "weekly" | "monthly" | "yearly";

/** Calculate the next local calendar date without month-end drift (e.g. Jan 31 -> Feb 28 -> Mar 31). */
export function nextRecurringDate(lastGenerated:string,frequency:RecurrenceFrequency,anchorDate:string=lastGenerated):string|null {
  const parse=(value:string)=>{
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||"").slice(0,10));
    if(!match)return null;
    const year=Number(match[1]),month=Number(match[2])-1,day=Number(match[3]);
    const date=new Date(year,month,day,12);
    return date.getFullYear()===year&&date.getMonth()===month&&date.getDate()===day?date:null;
  };
  const current=parse(lastGenerated),anchor=parse(anchorDate);
  if(!current||!anchor)return null;
  if(frequency==="daily"){current.setDate(current.getDate()+1);return localDateKey(current)}
  if(frequency==="weekly"){current.setDate(current.getDate()+7);return localDateKey(current)}
  let year=current.getFullYear(),month=current.getMonth();
  if(frequency==="monthly"){month+=1;if(month>11){year+=1;month=0}}
  else if(frequency==="yearly"){year+=1;month=anchor.getMonth()}
  else return null;
  const day=Math.min(anchor.getDate(),new Date(year,month+1,0).getDate());
  return localDateKey(new Date(year,month,day,12));
}

export function buildCumulativeExpenseSeries(dates: string[], transactions: Array<{ date: string; amount: number }>) {
  const orderedDates = [...dates].map(date => String(date).slice(0, 10)).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort((a, b) => a.localeCompare(b));
  const dailyMap = new Map<string, number>();
  for (const item of transactions) {
    const amount = Number(item.amount);
    const date = String(item.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) || amount <= 0) continue;
    dailyMap.set(date, (dailyMap.get(date) || 0) + amount);
  }
  const dailyValues = orderedDates.map(date => dailyMap.get(date) || 0);
  let total = 0;
  const cumulativeValues = dailyValues.map(value => (total += value));
  return { dates: orderedDates, dailyValues, cumulativeValues, total };
}

export function summarizeTransactions(events: FinanceEvent[]) {
  return events.reduce((totals, event) => {
    const amount=Number(event.amount);
    if (!Number.isFinite(amount) || amount <= 0 || event.kind === "transfer" || event.category === "Transfer") return totals;
    if (event.kind === "income") totals.income += amount;
    if (event.kind === "expense") totals.expense += amount;
    return totals;
  }, { income: 0, expense: 0 });
}

export function collectAccountNames(events: FinanceEvent[], storedNames: string[] = []) {
  const names = [...new Set(storedNames.map(name => String(name || "").trim()).filter(Boolean))];
  const add = (name?: string) => { const value=String(name||"").trim(); if(value&&!names.includes(value))names.push(value); };
  for (const event of events) {
    add(event.account);
    if (event.kind === "transfer") { add(event.fromAccount); add(event.toAccount); }
    else if (!event.account) add("نقدی");
  }
  return names;
}

export function calculateAccountBalances(events: FinanceEvent[], openingBalances: Record<string, number> = {}) {
  return events.reduce<Record<string, number>>((balances, event) => {
    const amount=Number(event.amount);
    if(!Number.isFinite(amount)||amount<=0)return balances;
    if (event.kind === "transfer") {
      if(!event.fromAccount||!event.toAccount||event.fromAccount===event.toAccount)return balances;
      balances[event.fromAccount] = (balances[event.fromAccount] || 0) - amount;
      balances[event.toAccount] = (balances[event.toAccount] || 0) + amount;
    } else {
      const account=event.account||"نقدی";
      balances[account] = (balances[account] || 0) + (event.kind === "income" ? amount : -amount);
    }
    return balances;
  }, Object.fromEntries(Object.entries(openingBalances).map(([name, amount]) => [name, Number.isFinite(amount) ? amount : 0])));
}

/** Resolve the complete active account inventory from saved names, saved detail records and transaction references. */
export function resolveActiveAccountNames(events: FinanceEvent[], storedNames: string[] = [], detailNames: string[] = [], deletedNames: Iterable<string> = []): string[] {
  return filterDeletedAccountNames(collectAccountNames(events, [...storedNames, ...detailNames]), deletedNames);
}

/** Sum the displayed balances from the same account rows shown to the user. */
export function sumAccountBalances(accounts: Array<{ balance: number }>): number {
  return accounts.reduce((total, account) => total + (Number.isFinite(Number(account.balance)) ? Number(account.balance) : 0), 0);
}

/** Compare two adjacent calendar weeks using inclusive ISO date-key boundaries. */
export function compareWeeklyExpenses<T extends { date: string; kind: string; amount: number; category?: string }>(
  events: T[],
  weekStartKey: string,
  todayKey: string,
) {
  const previousWeekStartKey = localDateOffset(-7, new Date(weekStartKey + "T12:00:00"));
  const isExpense = (item: T) => item.kind === "expense" && item.category !== "Transfer" && item.category !== "انتقال" && Number.isFinite(Number(item.amount)) && item.amount > 0;
  const currentTransactions = events.filter(item => {
    const date = String(item.date || "").slice(0, 10);
    return isExpense(item) && date >= weekStartKey && date <= todayKey;
  });
  const previousTransactions = events.filter(item => {
    const date = String(item.date || "").slice(0, 10);
    return isExpense(item) && date >= previousWeekStartKey && date < weekStartKey;
  });
  const currentTotal = currentTransactions.reduce((total, item) => total + Number(item.amount), 0);
  const previousTotal = previousTransactions.reduce((total, item) => total + Number(item.amount), 0);
  return {
    currentTransactions,
    previousTransactions,
    currentTotal,
    previousTotal,
    previousWeekStartKey,
    hasPreviousData: previousTransactions.length > 0,
    changePercent: previousTransactions.length > 0 && previousTotal > 0
      ? ((currentTotal - previousTotal) / previousTotal) * 100
      : null,
  };
}

export function isValidTransfer(amount: number, from: string, to: string): boolean {
  return Number.isFinite(amount) && amount > 0 && !!from && !!to && from !== to;
}

function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit) >= 0 ? "۰۱۲۳۴۵۶۷۸۹".indexOf(digit) : "٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

export function parseBankSms(message: string): { amount: number; kind: "income" | "expense"; bankName?: string; last4?: string } | null {
  const text = normalizeDigits(message).normalize("NFKC");
  const kind = /(واریز|دریافت|وصول|بستانکار|واریز به|deposit|credited|received)/i.test(text) ? "income" : /(برداشت|خرید|پرداخت|انتقال|بدهکار|کسر|withdraw|debit|purchase|charged)/i.test(text) ? "expense" : null;
  if (!kind) return null;
  const amountPatterns = [
    /(?:مبلغ(?:\\s+تراکنش)?|به\\s+مبلغ|amount)\\s*[:：]?\\s*([\\d,٬،.]+)/i,
    /(?:برداشت|واریز|خرید|پرداخت|انتقال|credited|debited|charged)\\s*[:：]?\\s*([\\d,٬،.]+)/i
  ];
  let amountText = "";
  for (const pattern of amountPatterns) {
    const match = text.match(pattern);
    if (match?.[1]) { amountText = match[1]; break; }
  }
  if (!amountText) {
    const candidates = [...text.matchAll(/\\d[\\d,٬،.\\s]{1,14}\\d|\\d+/g)]
      .map(match => match[0].replace(/[\\s,٬،.]/g, ""))
      .filter(value => value.length <= 12 && Number.isSafeInteger(Number(value)) && Number(value) > 0);
    amountText = candidates[0] || "";
  }
  const amount = Number(amountText.replace(/[\\s,٬،.]/g, ""));
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const last4Match = text.match(/(?:\\*{2,}|x{2,}|×{2,})\\s*(\\d{4})/i)
    || text.match(/(?:کارت|شماره\\s*کارت|شماره\\s*حساب|card|account|ending(?:\\s+in)?)\\s*[:：\\-]*\\s*(?:\\d{0,8}[\\*x×]{2,}\\s*)?(\\d{4})/i);
  const bankPatterns: Array<[RegExp, string]> = [
    [/بانک\\s*ملت|\\bmellat\\b/i, "ملت"],
    [/بانک\\s*ملی|\\bmelli\\b/i, "ملی"],
    [/بانک\\s*صادرات|\\bsaderat\\b/i, "صادرات"],
    [/بانک\\s*تجارت|\\btejarat\\b/i, "تجارت"],
    [/بانک\\s*سامان|\\bsaman\\b/i, "سامان"],
    [/بانک\\s*پاسارگاد|\\bpasargad\\b/i, "پاسارگاد"],
    [/بانک\\s*پارسیان|\\bparsian\\b/i, "پارسیان"],
    [/بانک\\s*کشاورزی|\\bkeshavarzi\\b/i, "کشاورزی"],
    [/بانک\\s*رفاه|\\brefah\\b/i, "رفاه"],
    [/بانک\\s*آینده|\\bayandeh\\b/i, "آینده"],
    [/بانک\\s*شهر|\\bshahr\\b/i, "شهر"],
    [/بانک\\s*سپه|\\bsepah\\b/i, "سپه"],
    [/بانک\\s*مسکن|\\bmaskan\\b/i, "مسکن"],
    [/بانک\\s*اقتصاد\\s*نوین|\\beghtesad\\s*novin\\b/i, "اقتصاد نوین"],
    [/بلوبانک|\\bblu\\s*bank\\b/i, "بلوبانک"],
    [/بانک\\s*رسالت|\\bresalat\\b/i, "رسالت"],
    [/بانک\\s*سینا|\\bsina\\b/i, "سینا"],
    [/بانک\\s*دی|\\bbank\\s*day\\b/i, "دی"]
  ];
  const bankName = bankPatterns.find(([pattern]) => pattern.test(text))?.[1];
  return { amount, kind, ...(bankName ? { bankName } : {}), ...(last4Match?.[1] ? { last4: last4Match[1] } : {}) };
}

/** Shared transaction validation used by both the sheet and its parent save handler. */
export function validatePersonalTransaction(amount: number): string | null {
  return Number.isFinite(amount) && amount > 0 ? null : "مبلغ باید بیشتر از صفر باشد";
}

export function resolvePersonalTransactionTitle(title: string, category: string, kind: "income" | "expense"): string {
  return title.trim() || category.trim() || (kind === "income" ? "درآمد" : "هزینه");
}

/** Returns the first actionable reason a transfer cannot be saved. */
export function transferValidationMessage(amount: number, accounts: string[], from: string, to: string): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return "مبلغ را وارد کنید";
  if (accounts.length < 2) return "برای انتقال ابتدا دو حساب بسازید";
  if (!from || !to) return "حساب مبدأ و مقصد را انتخاب کنید";
  if (from === to) return "حساب مبدأ و مقصد باید متفاوت باشند";
  return null;
}

/** Keep historical transaction account names from resurrecting remotely deleted accounts. */
export function filterDeletedAccountNames(names: string[], deletedNames: Iterable<string>): string[] {
  const deleted = new Set(Array.from(deletedNames, name => String(name).trim()).filter(Boolean));
  return names.filter(name => !deleted.has(name));
}
