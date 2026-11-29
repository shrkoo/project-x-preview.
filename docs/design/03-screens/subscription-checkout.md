# Subscription, checkout and receipts

Routes: `/subscription`, `/subscription/checkout`, `/subscription/receipts`. Show plan, entitlement, billing source, period, trial/grace and receipt history. Distribution channel is resolved server-side. Play build uses Google Play Billing only; **verify against current Play policy**. Web/non-Play adapters only after legal and merchant eligibility checks.

States: loading plan skeleton; empty free/no receipts; error with retry and provider request ID; offline read-only subscription snapshot, no checkout; no-permission only account owner/billing manager; long plan terms wrap; RTL/LTR price and receipt IDs bidi-safe; light/dark; 360/412 plan cards stack. Entitlements change only after verified server event/webhook, never redirect alone.