import test from "node:test";
import assert from "node:assert/strict";
import { comparePersonalFinancePulse, createPersonalFinancePulseSnapshot } from "./personal-finance-pulse.ts";
import { PERSONAL_FINANCE_FEATURES, isPersonalFinanceFeatureAvailable } from "./personal-finance-features.ts";

test("first pulse snapshot initializes without treating old history as new", () => {
  const result = comparePersonalFinancePulse(null, [{id:"old",amount:50,kind:"expense",date:"2026-12-01"}], "2026-12-03T10:00:00.000Z");
  assert.equal(result.delta.initialized, true);
  assert.equal(result.delta.addedCount, 0);
  assert.equal(Object.keys(result.snapshot.transactions).length, 1);
});

test("pulse detects only added, edited and removed records and calculates deterministic deltas", () => {
  const previous = createPersonalFinancePulseSnapshot([
    {id:"salary",amount:1000,kind:"income",date:"2026-12-01",updatedAt:"a"},
    {id:"food",amount:100,kind:"expense",date:"2026-12-02",updatedAt:"a"},
    {id:"transfer",amount:300,kind:"transfer",date:"2026-12-02",updatedAt:"a"}
  ], "2026-12-02T00:00:00.000Z");
  const result = comparePersonalFinancePulse(previous, [
    {id:"salary",amount:1100,kind:"income",date:"2026-12-01",updatedAt:"b"},
    {id:"food",amount:100,kind:"expense",date:"2026-12-02",updatedAt:"a"},
    {id:"new",amount:25,kind:"expense",date:"2026-12-03",updatedAt:"c"}
  ], "2026-12-03T10:00:00.000Z");
  assert.equal(result.delta.addedCount, 1);
  assert.equal(result.delta.updatedCount, 1);
  assert.equal(result.delta.removedCount, 1);
  assert.equal(result.delta.incomeDelta, 100);
  assert.equal(result.delta.expenseDelta, -75);
});

test("premium flags keep basic personal finance tools free and mark advanced analysis features premium", () => {
  assert.equal(isPersonalFinanceFeatureAvailable("accounts","free"), true);
  assert.equal(isPersonalFinanceFeatureAvailable("smsImport","free"), true);
  assert.equal(isPersonalFinanceFeatureAvailable("basicVoiceEntry","free"), true);
  assert.equal(isPersonalFinanceFeatureAvailable("deepAnalysis","free"), false);
  assert.equal(isPersonalFinanceFeatureAvailable("cashflowForecast","pro"), true);
  assert.equal(PERSONAL_FINANCE_FEATURES.personalizedReports.premium, true);
});
