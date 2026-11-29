# 03 — Screen specifications: public, auth and onboarding

Applies to `/`, `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/onboarding`, `/app-lock/setup`.

## Shared visual/layout
Centered responsive shell; brand mark and slogan; light-blue gradient accents; translucent white surface in light mode; solid elevated surface in dark mode; rounded 16–24px corners. Persian is RTL and uses locale-aware labels/digits; English is LTR. Forms use persistent labels, inline validation, password visibility toggle, explicit loading state and non-color-only error indication.

## Welcome
Purpose: explain personal/business value and route to signup/login. Components: wordmark, slogan, primary create-account CTA, secondary sign-in CTA, language selector, terms/privacy links. No financial data shown.

## Signup / login / recovery / reset
Use existing authentication provider only (A2). UI delegates to its existing service; do not invent new credentials, session storage or token lifecycle. Signup includes name/email/password, provider consent, Google sign-in. Login supports email/password and Google. Recovery uses a privacy-preserving neutral confirmation that does not reveal account existence. Reset validates recovery token via existing provider. Errors map to safe localized messages; provider raw errors never shown.

## Onboarding
Collect display name, country, language, preferred display currency, calendar and number system. Country defaults are suggestions; previously stored explicit user choices take precedence. Changing display currency never converts stored values. Explain Toman display semantics for Iran and distinguish IRR ledger code from display unit.

## App lock setup
Offer PIN, pattern and platform WebAuthn/biometric capability only when available. Store only platform-protected verifier/credential metadata; never store recoverable plaintext PIN. Provide recovery path through account authentication. Locking does not replace server auth (A18).

## Required states
- Loading: branded skeleton; submit buttons show progress and prevent duplicate submit.
- Empty: initial form fields with examples, never prefilled secrets.
- Error: field-level validation plus retryable service banner; retain non-sensitive draft values.
- Offline: explain authentication needs connectivity; cached public legal/help may remain readable.
- No permission: expired/revoked recovery token or provider denial gets safe recovery path.
- Long text: wrap labels/errors; no clipped controls; password fields remain usable.
- RTL/LTR: mirrored layout, directional icons and focus order; email/URL fields remain LTR.
- Light/dark: semantic contrast tokens; never use opacity alone for disabled/error.
- 360/412: single column, no horizontal scrolling, keyboard-safe submit action and scroll-to-first-error.