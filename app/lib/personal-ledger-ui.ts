import { formatMoney } from "./money";

export function cash(amount: number, currency: string, locale: string, digits: "fa" | "en") {
  return formatMoney(Number.isFinite(amount) ? amount : 0, currency, digits === "fa" ? "fa-IR" : locale);
}
