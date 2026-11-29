# 10 — Security and privacy

## Threat model
Assets: authentication sessions, personal transactions, company books, tax IDs, attachments, exports, provider secrets, invoices, webhook events and audit logs. Threats: account takeover, broken tenant isolation, IDOR, privilege escalation, CSRF, XSS, SQL injection, malicious uploads, webhook spoof/replay, data exfiltration, insider abuse, backup theft and accidental cross-company disclosure.

## Authentication and sessions
Retain existing auth/session provider (A2). Require server-side session validation and revocation. Sensitive actions (delete account, restore, payment changes, role elevation, export of business data) require recent reauthentication where provider supports it. Secure cookies, origin checks and session rotation follow existing service capabilities; do not create parallel auth state.

## App lock
Local-only privacy layer; protected platform storage for verifier/credential, cooldown after repeated failures, lock on background/inactivity, accessible fallback and account-auth recovery. Never store plaintext PIN/pattern or rely on app lock as server authorization.

## Data protection
TLS in transit; encryption at rest through platform-managed storage and field-level encryption for tax IDs/provider secrets where applicable. Object storage private by default, short-lived signed URLs, content-type/size limits and malware scanning. Secrets injected via environment/secret manager, never client bundle or repository.

## Roles
- Owner: full company control, billing, delete/export, roles and legal settings.
- Admin: operational settings, contacts, invoices and team management except ownership transfer/delete/billing-sensitive actions.
- Accountant: ledger, chart, periods, reports, tax summaries, invoices; no member role escalation.
- Bookkeeper: create/edit drafts and record operational entries; no period close or role management.
- Sales: customers, quotes/invoices within assigned scope; no ledger administration.
- Viewer: read-only permitted records and reports.
- External auditor: time-bound, read-only scoped access, export policy configurable, visible access expiry.
Every endpoint enforces permission server-side; client hiding is not authorization.

## Audit
Append-only audit records for login/security events where available, membership/role changes, exports, restores, invoice issue/void, journal post/reverse, payment state changes, tax profile edits and sensitive settings. Audit event records actor, workspace, action, resource, UTC timestamp, correlation ID and before/after hashes; redact secrets and sensitive payloads.

## Privacy rights and retention
Provide data export, correction, deletion request, consent/preferences and contact path. Deletion must account for legal accounting retention, disputes, tax obligations and backups; explain what is erased, anonymized or retained and why. Legal basis/retention periods vary by entity and customer jurisdiction; counsel review required. Do not promise immediate erasure where lawful retention applies.

## Security acceptance
Threat-model review; tenant-isolation tests; authorization matrix tests; webhook signature/replay tests; dependency and secret scans; upload tests; backup encryption/restore tests; privacy review; incident response and breach notification playbook.