# 12 — Notifications and email

## EmailProvider abstraction
Interface:
- `send(message: EmailMessage): Promise<EmailSendResult>`
- `renderTemplate(templateKey, locale, data): RenderedEmail`
- `verifyWebhook(headers, rawBody): VerifiedEvent`
- `handleBounce(event)`, `handleComplaint(event)`, `suppress(recipient, reason)`
- `getCapabilities()` for rate limits, regions, inbound support and webhook features.
Every send has idempotency/correlation ID, template version, locale, recipient hash and delivery status. Never log full reset links or sensitive financial data.

## Candidate comparison (research snapshot; revalidate before procurement)
| Provider | Cost model | Deliverability / operations | Company-country eligibility | Persian/RTL |
|---|---|---|---|---|
| Resend | Free tier currently lists 3,000/month; Pro $20/month for 50,000 with overage pricing. | Modern transactional API, webhooks and domain authentication; validate sender reputation and bounce/complaint event coverage for required plan. | Country and sanctions eligibility must be confirmed during signup/contract; do not assume an Iran-based entity can onboard. | HTML supports RTL when templates set `dir=rtl`, UTF-8 and tested fonts; provider does not replace template QA. |
| Amazon SES | Pay-as-you-go; current published Essentials pricing begins at $0.16/1,000 emails in the 0–10M tier; higher plans/region fees apply. | Mature AWS delivery service; production access, reputation management, suppression and event destinations require configuration. | AWS account eligibility and sanctions/contract rules must be checked for entity and operating country; AWS regions listed globally do not prove merchant eligibility. | MIME/HTML can carry UTF-8 and RTL; template implementation and client rendering require testing. |
| SendGrid (Twilio) | Tiered monthly/volume plans; obtain current quote/pricing for transactional volume and dedicated IP. | Established email API, event webhooks and deliverability tooling; confirm plan-level event and suppression capabilities. | Twilio states it does not accept payments from OFAC-restricted countries including Iran; account eligibility for Iran-based entity therefore cannot be assumed. | UTF-8 HTML and RTL markup are possible; template/client QA required. |

## Recommendation
Keep the adapter swappable. **Provisional first evaluation: Amazon SES** for scale and pay-as-you-go economics, only if legal entity/account eligibility and support responsiveness are confirmed. For fast developer experience, run a Resend proof-of-deliverability as alternate. Do not select or purchase until A3 and A8 are resolved. Iran-first launch may require a lawful, locally eligible provider or a self-hosted relay, subject to security and legal review; no unverified provider is recommended for Iranian onboarding.

## Email templates
- Password reset (existing auth provider owns flow; Homa templates only if supported).
- Company invitation and invitation reminder.
- Invoice delivery and payment receipt.
- Subscription receipt, renewal reminder, payment failure and cancellation.
- Security alert, export-ready and backup-ready.
All templates have Persian and English subject/preheader/body, text-only fallback, accessible CTA, expiry/context, support contact and preference handling. Transactional messages are separated from marketing.

## Bounce, complaint and rate limits
Track hard/soft bounce, complaint, deferred, delivered and provider rejection. Suppress hard bounces/complaints; never repeatedly retry permanent failures. Exponential backoff for transient errors; per-recipient and per-tenant limits; global circuit breaker; alert on bounce/complaint threshold. Respect provider quotas and avoid sending sensitive data in subject lines.

## Push
Web Push with explicit browser permission, device subscription lifecycle and revocation; notification inbox remains source of truth. Payload contains minimal opaque event ID, not financial amount or tax data. User controls categories and quiet hours. Android wrapper push approach chosen with TWA/Capacitor decision.