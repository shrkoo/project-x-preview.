# 07 — API specification

## Contract conventions
Base path `/v1`; JSON UTF-8; authenticated requests use the existing session mechanism (A2). Server derives actor and workspace membership from verified session; never trust client-supplied role. Use ISO dates/UTC timestamps, integer minor-unit amounts and explicit currency codes. Mutations accept `Idempotency-Key`; updates accept `If-Match` or version. Cursor pagination uses opaque `next_cursor`; default 25, max 100.

## Endpoint inventory
- Profile/preferences: GET/PATCH `/profile`; PATCH `/profile/preferences`; POST `/profile/onboarding`.
- Workspaces: GET/POST `/workspaces`; GET/PATCH `/workspaces/{id}`; POST `/workspaces/{id}/switch-context` (server validates membership).
- Personal: GET/POST `/personal/transactions`; GET/PATCH/DELETE `/personal/transactions/{id}`; GET/POST `/personal/accounts`; GET/PATCH `/personal/accounts/{id}`; GET/POST `/personal/budgets`; GET/PATCH/DELETE `/personal/budgets/{id}`; GET/POST `/personal/goals`; GET/PATCH/DELETE `/personal/goals/{id}`; GET `/personal/analytics`.
- Business: GET/POST `/business/companies`; GET/PATCH `/business/companies/{id}`; GET/POST `/business/contacts`; GET/PATCH `/business/contacts/{id}`; GET/POST `/business/invoices`; GET/PATCH `/business/invoices/{id}` (draft only); POST `/business/invoices/{id}/issue`; POST `/business/invoices/{id}/void`; POST `/business/invoices/{id}/send`; GET `/business/invoices/{id}/pdf`; POST `/business/invoices/{id}/payments`; GET `/business/journal`; POST `/business/journal`; GET `/business/reports/{reportType}`.
- Team/audit: GET/POST `/business/companies/{id}/invitations`; POST `/business/invitations/{id}/accept`; DELETE `/business/invitations/{id}`; GET `/business/companies/{id}/members`; PATCH `/business/companies/{id}/members/{memberId}`; GET `/business/companies/{id}/audit-log`.
- FX: GET `/fx/rates?base=&quote=&market=&at=`; POST `/fx/manual-rates`; POST `/fx/transaction-snapshots`.
- Notifications/help: GET/PATCH `/notifications`; PATCH `/notification-preferences`; GET `/help/articles`.
- Data: POST `/exports`; GET `/exports/{id}`; GET `/exports/{id}/download`; POST `/backups`; POST `/backups/restore/preview`; POST `/backups/restore`.
- Subscription: GET `/subscription/plans`; GET `/subscriptions/current`; POST `/subscriptions/checkout`; POST `/subscriptions/{id}/cancel`; POST `/subscriptions/{id}/restore`; POST `/webhooks/{provider}` (provider-authenticated, not user session).

## Standard errors
`{code,message,field_errors,request_id,retryable}`. Codes: VALIDATION_ERROR, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, VERSION_MISMATCH, IDEMPOTENCY_CONFLICT, RATE_LIMITED, PROVIDER_UNAVAILABLE, FX_RATE_AMBIGUOUS, FX_RATE_STALE, OFFLINE_UNSUPPORTED, INTERNAL_ERROR. Never expose stack traces or secrets.

## Security, limits and idempotency
- Validate session, CSRF/origin policy where cookie-based, and workspace permission on every request.
- Rate limits by user, IP and sensitive action; stricter for login-adjacent, invites, exports, recovery and checkout. Respect existing auth provider throttling.
- Idempotency stores request hash + response; same key/same body returns original result; same key/different body returns conflict.
- Webhook signature verification, timestamp tolerance, event deduplication and asynchronous processing; never trust redirect query parameters as payment proof.
- Pagination cursor is signed and scope-bound; filters validated and query parameters allowlisted.
- D1 migrations are additive and reversible where possible; backup before destructive migration; no direct client DB access.
