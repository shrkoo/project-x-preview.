# 18 — Provider evaluation and integration decision records

**Research snapshot:** 29 November 2026. Vendor pricing, coverage, sanctions, account eligibility and terms change; verify directly before procurement. No vendor is selected by this document.

## Email providers

| Candidate | Cost model (published snapshot) | Delivery and operations | Entity-country eligibility | Persian/RTL |
|---|---|---|---|---|
| Resend | Free currently lists 3,000 emails/month; Pro $20/month for 50,000 and $0.90/1,000 overage. | Transactional API and webhook events; AUP requires complaint rate below 0.08% and bounce below 4%. Validate suppression/bounce event coverage for required plan. | Country eligibility and sanctions must be confirmed during onboarding. No conclusion that an Iran-incorporated company can open/use an account. | UTF-8 HTML/text and `dir="rtl"` are implementable; Persian typography, Gmail/Outlook rendering and bidi need app-owned QA. |
| Amazon SES | Pay-as-you-go; current Essentials published tier begins $0.16/1,000 emails for first 10M; higher plans add monthly fees/capabilities. | Mature API, AWS event/suppression tooling; production access, domain authentication, reputation and feedback loops require configuration. | AWS account and service eligibility must be checked against entity country and sanctions. A regional endpoint in UAE/Bahrain does not itself establish eligibility for an Iranian entity. | UTF-8 MIME/HTML and RTL are implementable; template/client QA required. |
| SendGrid (Twilio) | Tiered plans/volume; obtain current transactional quote and dedicated-IP terms. | Established transactional API and event webhook ecosystem; confirm event retention, dedicated IP and suppression capabilities by plan. | Twilio public billing support excludes OFAC-restricted countries including Iran; exact SendGrid entity eligibility must be confirmed directly. Do not infer availability for an Iranian company. | UTF-8 HTML/text and RTL markup are possible; test major clients and Persian fonts. |

**Provisional recommendation:** evaluate Amazon SES first for cost and operational maturity, conditional on written country eligibility, sender-domain verification, data processing terms and production access. Run Resend as alternate for implementation speed. Keep adapter vendor-neutral. For Iran-first launch, do not assume any of these providers is available to an Iran-incorporated entity; seek a locally eligible, legally reviewed option if necessary. No sanctioned-country circumvention.

## FX / rate providers

An API's support for ISO code IRR does not prove it publishes a usable Iranian market rate, nor that the quote represents the user's intended buy/sell market.

| Candidate | IRR coverage | Update / limits (published) | Commercial license / limitations |
|---|---|---|---|
| Open Exchange Rates | IRR appears in its current supported-currency list. Validate returned IRR series quality and market relevance before use. | FAQ says hourly updates on plans, Unlimited every 10 minutes. Free is for personal/small-scale/open source; paid plan required for commercial/business use. Monthly limits depend on plan; confirm current quote. | Terms restrict reselling/providing API information as a product without a separate license. Obtain written rights for displaying/caching/redistributing data in a finance app. |
| Currencylayer (APILayer) | Product documents 170+ currencies and a live /list endpoint; retrieved public excerpt does not establish IRR specifically. Must call /list and test live/historical IRR before shortlisting. | Free: 100 requests/month, daily updates, USD base; Basic $14.99 / 10,000 requests, hourly; Enterprise $59.99 / 100,000, 10-minute; Enterprise+ $99.99 / 500,000, 60-second. Subject to change. | Documentation lists commercial use on paid plans; review full license, caching and redistribution restrictions before product display. |
| ExchangeRate-API | Supported-codes endpoint returns current currency list; live capability test required for IRR. Published midpoint data are not bank settlement rates. | Open endpoint daily, rate-limited, attribution required; Free daily with 1,500 requests/month; Pro advertises $10/month, hourly updates and 30,000 requests/month. | Terms permit commercial end-use but prohibit redistribution or providing programmatic/automatic access to rates as a product/service. Unsuitable for exposed rate feed absent written permission. |

**Provisional recommendation:** evaluate Open Exchange Rates only as an indicative reference source after paid commercial license and IRR market-quality validation. Keep Currencylayer as second candidate after live /list confirms IRR and contract confirms distribution rights. ExchangeRate-API is not recommended for exposed rate-data features unless written redistribution rights are granted. For Iranian IRR use cases, user-defined rates and transaction-stored rates are mandatory fallback/primary workflow; a generic global midpoint feed must never overwrite them.

### RateProvider contract
- `getRates(base, quotes, at, marketLabel?)`
- `getRate(base, quote, at, marketLabel, side?)`
- `validateManualRate(input)`
- `saveManualRate({base,quote,rate,marketLabel,side,validAt,note,evidenceRef})`
- `snapshotForTransaction({transactionId,rateId,rate,marketLabel,capturedAt})`
- Return provenance: provider, license key, market label, bid/ask/mid/indicative/manual, captured_at, valid_at, stale flag and confidence note.
- No hidden fallback from one market label to another. If market label is missing/ambiguous, request user selection or leave unconverted.

## Payment providers

### Iran / local candidates (candidate list only; no commitment)
- **Zarinpal:** a public page branded Zarinpal surfaced with merchant signup, identity verification, gateway application, document review/activation and API documentation. The surfaced host is not clearly the canonical Zarinpal domain, so verify authenticity and canonical vendor documentation before relying on it. Candidate for an Iran-registered merchant only after current eligibility, fee, settlement, tax and contractual terms are confirmed.
- **IDPay:** candidate to contact for merchant onboarding, API/webhook documentation, settlement and subscription/recurring support. Public eligibility and current commercial terms were not verified in this research pass; treat as unverified.
- **Zibal:** candidate to contact for merchant onboarding, API/webhook, settlement and recurring-payment capabilities. Public eligibility and current terms were not verified in this research pass; treat as unverified.

Confirm recurring billing support, settlement currency/bank account, merchant legal form, KYC/tax documentation and SaaS subscription permission.

### International candidates (merchant-country restrictions matter)
- **Stripe:** supported only for businesses in published supported countries/regions; Iran is not listed. Stripe restricted-jurisdiction terms explicitly include Iran. A company registered in another supported country must meet entity, tax ID, physical location, phone and bank requirements there. Do not route Iranian-origin business/persons through another entity to evade restrictions.
- **Adyen:** enterprise candidate for eligible incorporated merchants in supported regions; exact merchant country, business model, payout bank and country/payment method coverage require written onboarding confirmation. Not a presumed Iran option.
- **Paddle:** potential merchant-of-record candidate for SaaS where seller country and product are eligible; confirm supported seller jurisdictions, financial-services product acceptance, tax handling, payout and current restricted-country list before considering. No assumption of Iran eligibility.

### PaymentProvider contract
- `createCheckout({accountId,planId,channel,returnUrl,idempotencyKey})`
- `verifyWebhook({headers,rawBody})`
- `getSubscription(providerSubscriptionId)`
- `cancelSubscription(providerSubscriptionId,mode)`
- `restorePurchase(receiptOrToken)`
- `refund(providerPaymentId,amount,reason,idempotencyKey)` where provider/policy allow.
- `parseReceipt(providerPayload)`
All secrets stay server-side. Client never controls entitlement state.

### Subscription state machine
States: `trial`, `active`, `past_due`, `canceled`, `expired`.

Transitions:
- New eligible signup -> trial (only if plan offers trial) or active after verified successful payment.
- trial -> active on verified conversion; trial -> expired when trial ends without payment; trial -> canceled on cancellation.
- active -> past_due on verified renewal failure; active -> canceled on cancellation scheduled/effective according to provider terms; active -> expired on provider termination/refund/revocation where no entitlement remains.
- past_due -> active on verified recovery; past_due -> canceled if cancellation effective; past_due -> expired after configured grace period.
- canceled retains access until paid-through date if contract says so, then -> expired. Immediate cancellation is provider/plan-specific.
- expired may reactivate only via new verified purchase or provider-approved restore.

Webhook processing: verify signature over raw body and timestamp tolerance; unique provider event ID; durable inbox; idempotent transition; monotonic provider version/sequence when available; audit event; retryable async processing. Duplicate events return success without duplicate entitlement. Out-of-order events cannot regress newer state. Receipts are immutable and include provider, transaction ID, amount, currency, tax, timestamp, plan and channel.

### Distribution policy
- Play-distributed Android: Google Play Billing is the only subscription route per A6. **Verify against current Play policy** for billing, external offers, account-management links, alternative billing programs, regional exceptions and disclosure requirements.
- Web/non-Play Android: eligible PaymentProvider adapters only after country/legal/merchant approval.
- Server rejects checkout provider inconsistent with distribution channel. Never show Iranian gateway in Play build. Never infer channel from user-agent alone; use signed build config plus server allowlist.

## Source references
- Resend pricing: https://resend.com/pricing
- Resend acceptable use: https://resend.com/legal/acceptable-use
- Resend terms: https://resend.com/legal/terms-of-service
- Amazon SES pricing: https://aws.amazon.com/ses/pricing/
- AWS SES regions: https://aws.amazon.com/about-aws/whats-new/2026/11/amazon-simple-email-service-new-aws-regions/
- Twilio billing country restrictions: https://help.twilio.com/articles/223183268
- Open Exchange Rates supported currencies: https://docs.openexchangerates.org/reference/supported-currencies
- Open Exchange Rates FAQ: https://openexchangerates.org/faq
- Open Exchange Rates terms: https://openexchangerates.org/terms
- Currencylayer supported currencies: https://docs.apilayer.com/currencylayer/docs/supported-currencies
- Currencylayer plans/update frequency: https://docs.apilayer.com/currencylayer/docs/authentication-and-setup
- ExchangeRate-API supported codes: https://www.exchangerate-api.com/docs/supported-codes-endpoint
- ExchangeRate-API terms: https://www.exchangerate-api.com/terms
- ExchangeRate-API plans: https://www.exchangerate-api.com/docs/free
- Zarinpal-branded page surfaced in search (host authenticity not confirmed): https://v2.abrro.ir/payment-gateway
- Stripe supported countries: https://stripe.com/global
- Stripe restricted jurisdictions: https://stripe.com/legal/restricted-businesses
- Stripe foreign-country account requirements: https://support.stripe.com/questions/requirements-to-open-a-stripe-account-in-another-country
- Google Play Payments policy: https://support.google.com/googleplay/android-developer/answer/9858738?hl=en

## Verification checklist before selection
1. Written confirmation that provider can onboard exact registered entity and beneficial owners.
2. Written confirmation that Iran-origin customers/transactions and service delivery are permitted where relevant; never bypass restrictions.
3. Pricing, settlement currency, payout bank country, reserve/chargeback terms and refunds.
4. API/webhook signing, idempotency, retry policy, sandbox and SLA.
5. Data processing agreement, subprocessor list, residency and retention.
6. FX: IRR market definition, quality, history, redistribution/cache rights and attribution.
7. Email: SPF/DKIM/DMARC, bounce/complaint events, sending limits, sender verification and Persian delivery tests.
