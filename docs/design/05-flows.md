# 05 — End-to-end flows

## Auth and onboarding
1. Splash resolves session using existing provider; never invent parallel session state.
2. Welcome -> signup/login; Google sign-in delegates to existing OAuth provider and validates callback/state.
3. Forgot password returns neutral confirmation; reset consumes provider token; expired token routes to recovery.
4. Authenticated first visit -> onboarding -> region preferences -> optional app lock -> personal home.
5. Returning visit -> app lock if enabled -> session validation -> last authorized workspace.

## Personal money
- Add transaction: choose expense/income/transfer; amount/currency/date/account/category; validate; preview; submit with idempotency key; refresh ledger-derived balances.
- Transfer: select two distinct accounts; create balanced transfer pair; exclude from income/expense analytics.
- Budget: select category, period, currency and limit; define rollover/alert thresholds; save; progress derived from eligible transactions.
- Goal: define target/date/currency; optionally link account; record contribution as transaction/transfer; progress uses matching currency or explicit rate snapshot.

## Business operations
- Create company: capture jurisdiction and fiscal settings; validate tax identifier or mark unverified; create isolated workspace.
- Invoice lifecycle: draft -> validate -> issue with transactional number allocation -> immutable snapshot -> send/download -> record partial/full payment -> paid. Corrections use void/credit note; no issued-invoice mutation.
- Record payment: confirm amount/currency/date/method/reference; idempotent create; journal posting; receipt generated; invoice balance recomputed.
- Invite team: owner/admin selects email and assignable role; invitation token hashed, expiry set; email delivery event tracked; accept flow verifies account and membership; revoke/resend audited.

## Data, security and lifecycle
- Export/backup: choose scope and format -> permission/reauth -> asynchronous job -> encrypted short-lived download -> audit event.
- Restore: upload -> malware/type/size validation -> parse preview -> show conflicts and overwrite scope -> reauthenticate -> confirm -> transactional restore or staged import -> audit.
- Delete account: explain impact and retention exceptions -> reauthenticate -> confirm typed phrase -> revoke sessions/tokens -> queue deletion/anonymization per legal retention schedule -> confirmation and appeal/support path.
- Subscription: choose eligible plan -> resolve distribution channel -> create pending checkout -> provider confirmation/webhook -> active/trial/past_due/canceled/expired state -> receipt. Client redirect alone never activates entitlement.

## App lock
Set up method -> test local unlock -> save protected credential -> lock on background/inactivity -> biometric/PIN/pattern unlock -> cooldown after failed attempts -> account-auth recovery. Never permanently lock financial data behind unrecoverable local secret.

## Error/edge cases
Duplicate submits, webhook replay, stale invoice version, simultaneous invoice numbering, expired invite, email bounce, offline retry, rate-provider outage, FX source ambiguity, partial refunds, provider cancellation race and restore conflict all have explicit recovery and audit behavior.