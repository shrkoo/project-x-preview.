export type PersonalFinanceFeature =
  | "accounts"
  | "manualTransactions"
  | "smsImport"
  | "basicCategorySuggestions"
  | "basicReports"
  | "reminders"
  | "basicVoiceEntry"
  | "anomalyDetection"
  | "deepAnalysis"
  | "cashflowForecast"
  | "personalizedReports"
  | "advancedVoice";

export const PERSONAL_FINANCE_FEATURES: Record<PersonalFinanceFeature, { premium: boolean }> = {
  accounts: { premium: false },
  manualTransactions: { premium: false },
  smsImport: { premium: false },
  basicCategorySuggestions: { premium: false },
  basicReports: { premium: false },
  reminders: { premium: false },
  basicVoiceEntry: { premium: false },
  anomalyDetection: { premium: false },
  deepAnalysis: { premium: true },
  cashflowForecast: { premium: true },
  personalizedReports: { premium: true },
  advancedVoice: { premium: true }
};

export function isPersonalFinanceFeatureAvailable(feature: PersonalFinanceFeature, plan: "free" | "pro"): boolean {
  return !PERSONAL_FINANCE_FEATURES[feature].premium || plan === "pro";
}
