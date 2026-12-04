export function toLatinDigits(value: string): string {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, digit => {
    const persian = "۰۱۲۳۴۵۶۷۸۹".indexOf(digit);
    return String(persian >= 0 ? persian : "٠١٢٣٤٥٦٧٨٩".indexOf(digit));
  });
}
