const markdownNoise = /[*_#`~]/gu;

export function cleanAssistantText(value: string): string {
  return String(value || "")
    .replace(/\r\n?/gu, "\n")
    .replace(/\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?/gu, "")
    .replace(/^\s{0,3}#{1,6}\s*/gmu, "")
    .replace(/^\s*[-+]\s+/gmu, "• ")
    .replace(/^\s*\*\s+/gmu, "• ")
    .replace(/^\s*\d+[.)]\s+/gmu, match => match.trim() + " ")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gu, "$1 ($2)")
    .replace(/^\s*>\s?/gmu, "")
    .replace(/\s*\|\s*/gu, " · ")
    .replace(markdownNoise, "")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

export function assistantBrandFooter(language: string): string {
  const code = String(language || "en").toLowerCase().split(/[-_]/u)[0];
  const labels: Record<string,string> = {
    fa: "Homa AI · هوشمندی در تصمیم مالی",
    ku: "Homa AI · زیرەکی بۆ هەموو بڕیارێکی دارایی",
    ckb: "Homa AI · زیرەکی بۆ هەموو بڕیارێکی دارایی",
    en: "Homa AI · Intelligence for every financial decision",
    ar: "Homa AI · ذكاء لكل قرار مالي",
    tr: "Homa AI · Her finansal karar için zekâ"
  };
  return labels[code] || labels.en;
}

export function isFinancialAssistantContent(value: string): boolean {
  return /(مالی|حسابدار|حساب|درآمد|هزینه|موجودی|بودجه|پس.?انداز|قسط|تعهد|تراکنش|فاکتور|رسید|جمع|مبلغ|سود|زیان|بدهی|دارایی|وام|انتقال|روند|ماهانه|مالیات|حقوق|المجموع|المبلغ|الربح|الخسارة|المصروف|الإيراد|الميزانية|المدخرات|الرصيد|التحويل|toplam|harcama|gelir|gider|bakiye|bütçe|birikim|taksit|fatura|makbuz|invoice|expense|income|balance|budget|cash flow|accounting|financial|savings|installment|receipt|total|spend|spending|revenue|profit|cost|transaction|transactions|forecast|trend|tax|payroll|liability|asset|equity|loan|debt|transfer|amount|monthly)/iu.test(String(value || ""));
}
