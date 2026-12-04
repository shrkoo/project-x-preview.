import test from "node:test";
import assert from "node:assert/strict";
import { filterFinancialContextByConsent } from "../finance-consent.mjs";

function mockDb(allowed) {
  return {
    prepare(sql) {
      assert.match(sql, /SELECT allowed FROM ai_finance_consents WHERE user_id=\? LIMIT 1/);
      return {
        bind(userId) {
          return { first: async () => userId === "account-a" ? (allowed === null ? null : { allowed }) : null };
        }
      };
    }
  };
}

test("never forwards financial context when consent is missing or declined", async () => {
  const context = JSON.stringify({ marker: "private-finance" });
  assert.equal(await filterFinancialContextByConsent(mockDb(null), "account-a", context), "");
  assert.equal(await filterFinancialContextByConsent(mockDb(0), "account-a", context), "");
  assert.equal(await filterFinancialContextByConsent(mockDb(1), "account-b", context), "");
});

test("forwards financial context only for the account that explicitly allowed it", async () => {
  const context = JSON.stringify({ marker: "private-finance" });
  assert.equal(await filterFinancialContextByConsent(mockDb(1), "account-a", context), context);
  assert.equal(await filterFinancialContextByConsent(mockDb(0), "account-a", ""), "");
});

test("declined consent blocks personal attachments at the AI boundary", async () => {
  const { hasFinancialConsent } = await import("../finance-consent.mjs");
  assert.equal(await hasFinancialConsent(mockDb(0), "account-a"), false);
  assert.equal(await hasFinancialConsent(mockDb(1), "account-a"), true);
  assert.equal(await hasFinancialConsent(mockDb(1), "account-b"), false);
});
