# 08 — Localization and regionalization

## Standards
- Countries: ISO 3166-1 alpha-2 registry; include active status, localized names, default locale/currency/timezone and tax identifier strategy.
- Languages: BCP 47 tags; initial shipped translations fa and en (A10); architecture supports ar, tr, de and others.
- Currencies: current active ISO 4217 list sourced from a maintained registry; currency precision follows ISO metadata. IRR is the ledger currency code; Iranian Toman is a display denomination/label and must not be emitted as a fake ISO code.
- Calendars: Gregorian plus locale-relevant Persian/Jalali and supported Islamic calendars via Intl/CLDR where available; clearly distinguish calendar display from stored date.
- Digits: locale-aware latn, arab, arabext; parsing accepts localized digits and normalizes to numeric storage.
- Week start/weekend/timezone: country defaults are suggestions; saved user overrides win. Use IANA timezone database identifiers.
- Use Intl.NumberFormat, Intl.DateTimeFormat, Intl.DisplayNames and CLDR data; isolate numeric/currency fragments with bidi controls where needed. Never hand-roll currency symbol placement for every locale.

## IRR and Toman
- Store amount as IRR minor units according to ISO precision, with explicit code and display preference.
- UI may render Toman for Iranian-facing display only through a documented 10:1 denomination transformation; no stored amount mutation and no silent transformation of transaction data. Confirm rounding, legacy values and legal accounting conventions before enabling.
- Do not label a transaction as converted if only its display denomination changed.
- Never use one presumed “official” IRR exchange rate. User selects market label/source (e.g. user-defined market category), rate timestamp, buy/sell/mid and evidence note; system keeps separate rate series.

## Tax IDs
Country-specific registry strategy: plugin/adapters by jurisdiction; validate syntax/checksum locally where officially documented; remote verification only where an authoritative registry and lawful access exist. Store status VALIDATED_FORMAT, VERIFIED_REGISTRY, UNVERIFIED, INVALID_FORMAT, EXPIRED where meaningful; record method/source/time. Unsupported countries must be marked UNVERIFIED, never falsely marked valid. Avoid retaining raw tax identifiers unencrypted.

## Rollout
Phase 1: Persian and English; full fa/en strings for active screens, emails, help and legal drafts. Phase 2: add locales after native review and country-specific tax/accounting support. Locale fallback is explicit and visible to QA; no mixed-language controls in released UI.

## QA
Test pluralization, sorting, collation, date boundaries, leap years, Persian calendar conversion, DST, RTL punctuation, long translations, digits, screen reader names, PDF layout, input parsing and copy/paste in fa/en across 360/412 widths and light/dark modes.