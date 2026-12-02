export type ChartPoint = { x: number; y: number; value: number; dayIndex: number; date: string; label: string };

/** One geometry source for the SVG, selection hit-testing, tooltip and axis labels. */
export function pointFor(
  dayIndex: number,
  dates: readonly string[],
  value: number,
  maxValue: number,
  direction: "rtl" | "ltr" = "ltr",
  label?: string,
): ChartPoint {
  const index = Math.max(0, Math.min(Math.max(0, dates.length - 1), Math.trunc(dayIndex)));
  const date = dates[index] || "";
  const x = dates.length <= 1 ? (direction === "rtl" ? 292 : 20) : direction === "rtl"
    ? 292 - (index / (dates.length - 1)) * 272
    : 20 + (index / (dates.length - 1)) * 272;
  const y = Math.max(16, Math.min(168, 168 - (value / Math.max(1, maxValue)) * 152));
  return { x, y, value, dayIndex: index, date, label: label ?? date };
}
