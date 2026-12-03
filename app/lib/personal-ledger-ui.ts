import { formatMoney } from "./money";

export function cash(
  amount: number,
  currency: string,
  locale: string,
  digits: "fa" | "en",
) {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const resolvedLocale = digits === "fa" ? "fa-IR" : locale;
  return formatMoney(safeAmount, currency, resolvedLocale);
}
