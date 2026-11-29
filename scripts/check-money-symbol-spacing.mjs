import assert from "node:assert/strict";
import { formatMoney, isSymbolOnlyCurrencyLabel } from "../app/lib/money.ts";

for (const symbol of ["$", "CA$", "A$", "£", "€", "₺", "₹"]) {
  assert.equal(isSymbolOnlyCurrencyLabel(symbol), true, symbol + " should be treated as a symbol-only label");
}
for (const label of ["USD", "AED", "Toman", "IRR", ""]) {
  assert.equal(isSymbolOnlyCurrencyLabel(label), false, label + " should retain label spacing");
}

const usd = formatMoney(12.34, "USD", "en-US");
assert.match(usd, /\$12\.34/, "symbol-only USD label must touch its amount");
assert.doesNotMatch(usd, /\$\s+12\.34/, "symbol-only USD label must not insert a space");
const euro = formatMoney(12.34, "EUR", "en-US");
assert.match(euro, /€12\.34/, "symbol-only EUR label must touch its amount");
const cad = formatMoney(12.34, "CAD", "en-US");
assert.match(cad, /CA\$12\.34/, "symbol-only CA$ label must touch its amount");
console.log("money symbol spacing checks: PASS");
