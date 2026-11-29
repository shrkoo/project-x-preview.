# Onboarding and app-lock setup

Routes: `/onboarding`, `/app-lock/setup`. Collect display name, country, language, preferred display currency, calendar, digits, timezone and week start. Country defaults never overwrite stored explicit preferences. Currency preference never converts prior transactions.

App lock offers PIN/pattern/platform WebAuthn only when supported; protect credential material with platform storage; test unlock before enabling; recovery uses existing account auth.

States: loading profile/defaults skeleton; empty fields with examples; errors retain safe draft and show inline reason; offline permits local preference draft only if safely supported, otherwise blocks completion; no permission for revoked session returns to auth; long localized country names wrap; RTL/LTR and bidi-safe currency/IDs; light/dark; 360/412 single-column, keyboard and safe-area handling. App-lock failure uses cooldown and recovery, never permanent local lockout.