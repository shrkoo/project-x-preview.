export function cash(amount: number, currency: string, locale: string, digits: "fa" | "en") {
  return new Intl.NumberFormat(digits === "fa" ? "fa-IR" : locale, { style: "currency", currency, maximumFractionDigits: currency === "IRR" ? 0 : 2 }).format(Number.isFinite(amount) ? amount : 0);
}
