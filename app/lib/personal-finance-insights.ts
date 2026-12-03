export type PersonalInsightTransaction = {
  id?: string;
  title?: string;
  category?: string;
  amount: number;
  kind: "income" | "expense" | "transfer";
  date: string;
  account?: string;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  currency?: string;
};
export type PersonalInsightAccount = { id?: string; name: string; balance: number; type?: string; currency?: string; openingBalance?: number };
type InsightInput = {
  items: PersonalInsightTransaction[];
  accounts: PersonalInsightAccount[];
  periodStart: string;
  periodEnd: string;
  asOfDate: string;
  currency?: string;
};
const DAY = 86_400_000;
function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T12:00:00Z");
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}
function dateKey(date: Date) { return date.toISOString().slice(0, 10); }
function amountOf(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}
function median(values: number[]) {
  const sorted = [...values].filter(Number.isFinite).sort((a,b)=>a-b);
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle-1] + sorted[middle]) / 2;
}
function previousComparableRange(start: Date, end: Date, asOf: Date) {
  const elapsedEnd = asOf.getTime() < end.getTime() ? asOf : end;
  const elapsedDays = Math.max(0, Math.floor((elapsedEnd.getTime() - start.getTime()) / DAY) + 1);
  const previousMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth()-1, 1, 12));
  const previousStart = new Date(Date.UTC(previousMonth.getUTCFullYear(), previousMonth.getUTCMonth(), 1, 12));
  const lastDay = new Date(Date.UTC(previousStart.getUTCFullYear(), previousStart.getUTCMonth()+1, 0, 12)).getUTCDate();
  const previousEnd = new Date(Date.UTC(previousStart.getUTCFullYear(), previousStart.getUTCMonth(), Math.min(Math.max(1,elapsedDays),lastDay), 12));
  return { start: dateKey(previousStart), end: dateKey(previousEnd), elapsedDays };
}
export function buildPersonalFinanceInsights(input: InsightInput) {
  const start = parseDate(input.periodStart);
  const end = parseDate(input.periodEnd);
  const asOf = parseDate(input.asOfDate);
  const validItems = (Array.isArray(input.items) ? input.items : []).flatMap(item => {
    const date = parseDate(item?.date);
    const amount = amountOf(item?.amount);
    if (!date || !amount || !["income","expense","transfer"].includes(item.kind)) return [];
    return [{ date: item.date, kind: item.kind, amount, currency: String(item.currency || input.currency || "UNKNOWN").slice(0,12), title: String(item.title||"").trim().slice(0,80), category: String(item.category||"Other").trim().slice(0,48)||"Other", account: String(item.account||"").trim().slice(0,48) }];
  });
  const eligible = validItems.filter(item => !asOf || item.date <= input.asOfDate);
  const selectedCurrency = String(input.currency || "").slice(0,12);
  const currencyItems = eligible.filter(item => !selectedCurrency || item.currency === selectedCurrency);
  const periodItems = start && end ? currencyItems.filter(item => item.date >= input.periodStart && item.date <= input.periodEnd) : [];
  const expenses = periodItems.filter(item=>item.kind==="expense" && !["transfer","انتقال"].includes(item.category.toLowerCase()));
  const income = periodItems.filter(item=>item.kind==="income" && !["transfer","انتقال"].includes(item.category.toLowerCase()));
  const totalExpense = expenses.reduce((sum,item)=>sum+item.amount,0);
  const totalIncome = income.reduce((sum,item)=>sum+item.amount,0);
  const byCategory = new Map<string,number>();
  for (const item of expenses) byCategory.set(item.category,(byCategory.get(item.category)||0)+item.amount);
  const categoryBreakdown = [...byCategory.entries()].map(([category,amount])=>({category,amount,sharePercent:totalExpense>0?Math.round(amount/totalExpense*1000)/10:0})).sort((a,b)=>b.amount-a.amount).slice(0,8);
  const comparable = start && end && asOf ? previousComparableRange(start,end,asOf) : null;
  const previousExpenses = comparable ? currencyItems.filter(item=>item.kind==="expense" && item.date>=comparable.start && item.date<=comparable.end && !["transfer","انتقال"].includes(item.category.toLowerCase())) : [];
  const previousTotal = previousExpenses.reduce((sum,item)=>sum+item.amount,0);
  const currentComparableEnd = comparable && asOf ? dateKey(new Date(Math.min(end?.getTime()||asOf.getTime(),asOf.getTime()))) : input.periodEnd;
  const currentComparable = start ? expenses.filter(item=>item.date>=input.periodStart && item.date<=currentComparableEnd) : [];
  const currentComparableTotal = currentComparable.reduce((sum,item)=>sum+item.amount,0);
  const changePercent = previousTotal>0 ? Math.round((currentComparableTotal-previousTotal)/previousTotal*1000)/10 : null;
  const recentWindowStart = asOf ? dateKey(new Date(asOf.getTime()-120*DAY)) : "0000-01-01";
  const recentExpenses = currencyItems.filter(item=>item.kind==="expense" && item.date>=recentWindowStart);
  const groups = new Map<string,typeof recentExpenses>();
  for (const item of recentExpenses) {
    const normalizedTitle=item.title.toLocaleLowerCase().replace(/\s+/g," ").trim();
    if(!normalizedTitle) continue;
    const key=normalizedTitle+"|"+item.category+"|"+item.account;
    const list=groups.get(key)||[];list.push(item);groups.set(key,list);
  }
  const recurringCandidates = [...groups.values()].flatMap(list=>{
    if(list.length<3)return [];
    const sorted=[...list].sort((a,b)=>a.date.localeCompare(b.date));
    const intervals=sorted.slice(1).map((item,index)=>(parseDate(item.date)!.getTime()-parseDate(sorted[index].date)!.getTime())/DAY);
    const typicalInterval=median(intervals);
    if(typicalInterval<6||typicalInterval>40)return [];
    const amount=median(sorted.map(item=>item.amount));
    return [{title:sorted[0].title,category:sorted[0].category,account:sorted[0].account||null,occurrences:sorted.length,typicalIntervalDays:Math.round(typicalInterval),typicalAmount:amount,estimatedMonthlyAmount:Math.round(amount*30/typicalInterval)}];
  }).sort((a,b)=>b.estimatedMonthlyAmount-a.estimatedMonthlyAmount).slice(0,8);
  const anomalyCandidates = expenses.flatMap(item=>{
    const sameCategory=expenses.filter(other=>other.category===item.category && other.title!==item.title);
    if(sameCategory.length<4)return [];
    const baseline=median(sameCategory.map(other=>other.amount));
    return baseline>0 && item.amount>=baseline*3 ? [{title:item.title,category:item.category,date:item.date,amount:item.amount,categoryMedian:baseline,multipleOfMedian:Math.round(item.amount/baseline*10)/10}] : [];
  }).sort((a,b)=>b.multipleOfMedian-a.multipleOfMedian).slice(0,5);
  const accountRows=(Array.isArray(input.accounts)?input.accounts:[]).filter(item=>item&&String(item.name||"").trim()).map(item=>({id:String(item.id||""),name:String(item.name).trim().slice(0,48),balance:Number.isFinite(Number(item.balance))?Number(item.balance):0,type:String(item.type||"cash").slice(0,24),currency:String(item.currency||input.currency||"").slice(0,12),openingBalance:Number(item.openingBalance)||0}));
  const trackedBalancesByCurrency=accountRows.reduce<Record<string,number>>((totals,item)=>{const currency=item.currency||input.currency||"unknown";totals[currency]=(totals[currency]||0)+item.balance;return totals;},{});
  const uniqueAccountCurrencies=[...new Set(accountRows.map(item=>item.currency).filter(Boolean))];
  const totalTrackedBalance=input.currency?trackedBalancesByCurrency[input.currency]||0:uniqueAccountCurrencies.length<=1?Object.values(trackedBalancesByCurrency)[0]||0:null;
  const creditDebtAccounts=accountRows.filter(item=>["credit","card"].includes(item.type)&&item.balance<0).map(item=>({name:item.name,currency:item.currency,outstanding:Math.abs(item.balance)}));
  const creditDebtByCurrency=creditDebtAccounts.reduce<Record<string,number>>((totals,item)=>{const currency=item.currency||"unknown";totals[currency]=(totals[currency]||0)+item.outstanding;return totals;},{});
  const totalCreditDebt=input.currency?creditDebtByCurrency[input.currency]||0:uniqueAccountCurrencies.length<=1?Object.values(creditDebtByCurrency)[0]||0:null;
  const liquidByCurrency=accountRows.filter(item=>["bank","cash","wallet","savings"].includes(item.type)&&item.balance>0).reduce<Record<string,number>>((totals,item)=>{const currency=item.currency||"unknown";totals[currency]=(totals[currency]||0)+item.balance;return totals;},{});
  const liquidAvailableBalance=input.currency?liquidByCurrency[input.currency]||0:uniqueAccountCurrencies.length<=1?Object.values(liquidByCurrency)[0]||0:null;
  const daysElapsed=comparable?.elapsedDays||0;
  const daysInPeriod=start&&end?Math.max(1,Math.floor((end.getTime()-start.getTime())/DAY)+1):0;
  const daysRemaining=asOf&&end?Math.max(0,Math.floor((end.getTime()-asOf.getTime())/DAY)):0;
  const averageDailyExpense=daysElapsed>0?Math.round(currentComparableTotal/daysElapsed):null;
  const projectedPeriodExpense=averageDailyExpense===null?null:Math.round(currentComparableTotal+averageDailyExpense*daysRemaining);
  const savingsRate=totalIncome>0?Math.round((totalIncome-totalExpense)/totalIncome*1000)/10:null;
  const duplicateGroups=new Map<string,typeof eligible>();
  for(const item of currencyItems.filter(item=>item.kind!=="transfer")){
    const title=item.title.toLocaleLowerCase().replace(/\s+/g," ").trim();
    if(!title)continue;
    const key=[item.date,item.amount,title,item.account].join("|");
    const list=duplicateGroups.get(key)||[];list.push(item);duplicateGroups.set(key,list);
  }
  const possibleDuplicates=[...duplicateGroups.values()].filter(list=>list.length>1).map(list=>({date:list[0].date,title:list[0].title,amount:list[0].amount,account:list[0].account||null,occurrences:list.length})).slice(0,5);
  const estimatedRunwayDays=averageDailyExpense&&averageDailyExpense>0&&liquidAvailableBalance!==null&&liquidAvailableBalance>0?Math.floor(liquidAvailableBalance/averageDailyExpense):null;
  return {
    dataCoverage:{currency:selectedCurrency || null,validTransactions:currencyItems.length,totalValidTransactions:eligible.length,periodTransactions:periodItems.length,accountCount:accountRows.length,asOfDate:input.asOfDate},
    currentPeriod:{income:totalIncome,expenses:totalExpense,net:totalIncome-totalExpense,transactionCount:periodItems.length},
    previousComparablePeriod:comparable?{start:comparable.start,end:comparable.end,expenses:previousTotal,transactionCount:previousExpenses.length}:null,
    comparison:{currentComparableExpenses:currentComparableTotal,previousComparableExpenses:previousTotal,changePercent,comparableDays:daysElapsed},
    savingsRatePercent:savingsRate,
    categoryBreakdown,
    recurringExpenseCandidates:recurringCandidates,
    unusualExpenses:anomalyCandidates,
    cashFlowProjection:{averageDailyExpense,projectedPeriodExpense,daysRemaining,daysInPeriod,clearlyAnEstimate:true},
    possibleDuplicates,
    accounts:{
      count:accountRows.length,totalTrackedBalance,totalTrackedBalancesByCurrency:trackedBalancesByCurrency,balances:accountRows.map(({id,...account})=>account),
      liabilities:{creditCardDebt:totalCreditDebt,creditCardDebtByCurrency:creditDebtByCurrency,creditAccounts:creditDebtAccounts,interestRatesKnown:false},
      liquidity:{liquidAvailableBalance,liquidAvailableByCurrency:liquidByCurrency,estimatedRunwayDays,estimateOnly:true},
      balanceDefinition:"Opening balance plus linked income, expenses and transfers. Income minus expenses is not an account balance; currencies are never added together."
    }
  };
}

export type PersonalFinanceInsights = ReturnType<typeof buildPersonalFinanceInsights>;
