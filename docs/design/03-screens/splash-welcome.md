# Splash and welcome

Routes: `/`. Purpose: brand recognition and entry to sign-up/sign-in. Layout: Homa AI mark, bilingual slogan, concise value proposition, primary create-account CTA, secondary sign-in CTA, locale selector and legal links. No financial data or fake progress indicator.

Controls: welcome-signup, welcome-login, welcome-language, legal links (inventory IDs in 04-button-inventory.csv). Splash resolves existing session only; no new session storage.

States: loading = short branded transition; empty = not applicable (static shell); error = render fallback mark and retry route; offline = public shell remains usable; no-permission = not applicable; long text = wrap slogan and locale labels; RTL/LTR = mirror layout, preserve wordmark and URL direction; light/dark = semantic surfaces; 360/412 = single-column centered layout, CTA full width, no horizontal scroll.