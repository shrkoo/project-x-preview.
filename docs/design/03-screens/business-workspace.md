# Business home and company setup

Routes: `/business`, `/business/companies/new`. Home displays company identity, country, base currency, fiscal year, current role, key receivables/payables and quick links. Company form captures legal/trade name, registration country, address, tax ID and validation status, timezone, fiscal year, base currency and invoice locale. Switcher is company-scoped.

States: loading skeleton; empty no-company onboarding; errors preserve draft; offline read-only cached dashboard and block company create; no-permission hides company or displays non-leaking denial; long legal names wrap; RTL/LTR with tax IDs and codes LTR; light/dark; 360/412 cards stack and company switcher is reachable.