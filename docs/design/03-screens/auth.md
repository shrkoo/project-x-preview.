# Authentication screens

Routes: `/signup`, `/login`, `/forgot-password`, `/reset-password`. Existing authentication and session provider only (A2); this UI must not replace or fork auth logic.

Signup: full name, email, password, terms/privacy links, submit and Google sign-in. Login: email, password, Google sign-in, recovery link. Recovery: email and submit; neutral response avoids account enumeration. Reset: new password, confirmation, submit; token validation delegated to provider.

All states: loading shows button progress and disables duplicate submits; empty is clean labeled fields; error is field-level plus service banner; offline explains auth needs network and preserves non-secret draft; no-permission covers invalid/expired token or provider denial with safe next step; long text wraps errors and labels; RTL/LTR with email/password inputs LTR and surrounding layout mirrored; light/dark semantic contrast; 360/412 keyboard-safe, scroll-to-error, full-width submit. Never reveal whether a recovery email exists.