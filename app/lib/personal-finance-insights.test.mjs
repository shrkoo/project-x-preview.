import test from "node:test";
import assert from "node:assert/strict";
import { buildPersonalFinanceInsights } from "./personal-finance-insights.ts";

test("personal insights exclude transfers and compare equivalent elapsed days",()=>{
 const result=buildPersonalFinanceInsights({
  periodStart:"2026-12-01",periodEnd:"2026-12-31",asOfDate:"2026-12-10",
  accounts:[{name:"Bank",balance:900}],
  items:[
   {kind:"income",amount:2000,date:"2026-12-02",category:"Salary"},
   {kind:"expense",amount:400,date:"2026-12-03",category:"Food",title:"Groceries"},
   {kind:"expense",amount:200,date:"2026-12-08",category:"Transport",title:"Taxi"},
   {kind:"transfer",amount:1000,date:"2026-12-09",category:"Transfer",title:"Move"},
   {kind:"expense",amount:300,date:"2026-11-03",category:"Food",title:"Groceries"}
  ]
 });
 assert.equal(result.currentPeriod.income,2000);
 assert.equal(result.currentPeriod.expenses,600);
 assert.equal(result.currentPeriod.net,1400);
 assert.equal(result.previousComparablePeriod.start,"2026-11-01");
 assert.equal(result.previousComparablePeriod.end,"2026-11-10");
 assert.equal(result.previousComparablePeriod.expenses,300);
 assert.equal(result.comparison.changePercent,100);
 assert.equal(result.accounts.totalTrackedBalance,900);
 assert.equal(result.cashFlowProjection.clearlyAnEstimate,true);
});

test("recurring expense candidates require at least three reasonably periodic entries",()=>{
 const result=buildPersonalFinanceInsights({
  periodStart:"2026-12-01",periodEnd:"2026-12-31",asOfDate:"2026-12-10",accounts:[],
  items:[
   {kind:"expense",amount:50,date:"2026-09-10",category:"Subscriptions",title:"Music"},
   {kind:"expense",amount:50,date:"2026-10-10",category:"Subscriptions",title:"Music"},
   {kind:"expense",amount:55,date:"2026-11-10",category:"Subscriptions",title:"Music"},
   {kind:"expense",amount:10,date:"2026-12-02",category:"Food",title:"Snack"}
  ]
 });
 assert.equal(result.recurringExpenseCandidates.length,1);
 assert.equal(result.recurringExpenseCandidates[0].title,"Music");
 assert.equal(result.recurringExpenseCandidates[0].occurrences,3);
});

test("invalid dates, zero values and future transactions are ignored",()=>{
 const result=buildPersonalFinanceInsights({
  periodStart:"2026-12-01",periodEnd:"2026-12-31",asOfDate:"2026-12-03",accounts:[],
  items:[
   {kind:"expense",amount:100,date:"2026-12-02",category:"Food"},
   {kind:"expense",amount:100,date:"2026-12-04",category:"Food"},
   {kind:"expense",amount:100,date:"2026-02-30",category:"Food"},
   {kind:"expense",amount:0,date:"2026-12-01",category:"Food"}
  ]
 });
 assert.equal(result.dataCoverage.validTransactions,1);
 assert.equal(result.currentPeriod.expenses,100);
});

test("credit liabilities, liquid runway and possible duplicates are evidence-based",()=>{
 const result=buildPersonalFinanceInsights({
  periodStart:"2026-12-01",periodEnd:"2026-12-31",asOfDate:"2026-12-10",
  accounts:[
   {name:"Bank",balance:1000,type:"bank"},
   {name:"Credit card",balance:-400,type:"credit"}
  ],
  items:[
   {kind:"expense",amount:100,date:"2026-12-02",category:"Food",title:"Market",account:"Bank"},
   {kind:"expense",amount:100,date:"2026-12-02",category:"Food",title:"Market",account:"Bank"}
  ]
 });
 assert.equal(result.accounts.liabilities.creditCardDebt,400);
 assert.equal(result.accounts.liquidity.liquidAvailableBalance,1000);
 assert.equal(result.accounts.liquidity.estimatedRunwayDays,100);
 assert.equal(result.possibleDuplicates.length,1);
 assert.equal(result.possibleDuplicates[0].occurrences,2);
});
