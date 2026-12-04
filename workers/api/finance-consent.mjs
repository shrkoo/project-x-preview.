export async function hasFinancialConsent(db, userId) {
  const consent = await db.prepare("SELECT allowed FROM ai_finance_consents WHERE user_id=? LIMIT 1").bind(userId).first();
  return Number(consent?.allowed) === 1;
}

export async function filterFinancialContextByConsent(db, userId, financialContext) {
  if (!financialContext) return "";
  return await hasFinancialConsent(db, userId) ? financialContext : "";
}
