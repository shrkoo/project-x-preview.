# Homa AI — Design index

**Product:** Homa AI (هما AI)  
**Persian slogan:** «هوشمندی در هر تصمیم مالی»  
**English slogan:** “Intelligence in every financial decision”  
**Design status:** Stage 1 — design only. No application code changed.  
**Baseline repository:** `shrkoo/project-x-preview.`  
**Source branch:** `feature/homa-auth-part1`  
**Source HEAD:** `b004d3b7bb3275f90eeb92139c9e7f4ae2751008`  
**Design branch:** `docs/full-design`

## Scope and guardrails

This documentation describes a production-grade personal and small-business finance product, launching in Iran first and expanding internationally. Existing Cloudflare Worker + D1 and existing authentication/session services are retained as integration constraints. No app code, auth, Worker, API, D1 schema, or storage keys are modified in Stage 1.

## Assumptions register

All unresolved decisions are explicit assumptions, not facts or approvals. Revisit each before the dependent implementation/release milestone.

| ID | Assumption / decision to validate | Impact / validation gate |
|---|---|---|
| A1 | Existing Cloudflare Worker + D1 remain the backend and persistence platform; no replacement is planned. | Confirm deployed environments, D1 ownership, migration process, backup/restore and limits before M1/M5. |
| A2 | Existing login, sign-up, Google sign-in, password recovery and session service remain the intended identity provider. Homa AI is designed on top of it, not as a replacement. | Audit existing flows, token/session contracts and provider constraints before M2. No auth changes without milestone approval. |
| A3 | Email vendor is undecided. Implement against an EmailProvider abstraction with send, template rendering, bounce/complaint events, suppression, rate limits and delivery observability. | Select vendor only after legal-entity country, sender-domain and deliverability tests are known. |
| A4 | FX vendor is undecided. Implement against RateProvider; support user-defined manual rates, source metadata, timestamps, validity and immutable per-transaction rate snapshots. | Confirm IRR coverage, commercial license, redistribution rights, rate provenance and regional access before M3/M5. Never presume one official IRR rate. |
| A5 | Payment gateways are undecided. Use PaymentProvider and provider-specific adapters; webhooks are signed, idempotent and auditable. | Select providers only after entity country, merchant eligibility, sanctions/compliance review, currency settlement and target distribution are confirmed. |
| A6 | Google Play distributed Android build uses Google Play Billing as the only subscription purchase route. | Every Google Play policy item in this design is marked **verify against current Play policy** before release. |
| A7 | Web and non-Play Android distribution may use eligible regional/international gateways, subject to merchant-country eligibility and applicable law. | No gateway is assumed usable from Iran or any other country until the provider confirms eligibility in writing. |
| A8 | Legal entity is not yet registered. Design remains entity-agnostic; Iran is the first launch market, international expansion follows. | Entity jurisdiction is a release-blocking decision for payment accounts, tax invoicing, Play developer account, hosting and privacy compliance. |
| A9 | Initial product personas are Iranian individual, small-business owner/accountant, and international user. | Validate through discovery and usability testing. |
| A10 | Initial UI languages are Persian and English; architecture supports additional locales. Persian defaults to RTL; English defaults to LTR. | Validate terminology, locale fallbacks and all localized screens before release. |
| A11 | A user may own or belong to multiple companies. Personal and each company workspace are isolated contexts with explicit switching. | Validate membership and authorization model before M5/M6. |
| A12 | Money is stored as integer minor units with ISO 4217 currency codes; displayed Toman is a presentation unit for Iranian users and does not silently mutate stored IRR amounts. | Validate currency precision and Toman/IRR display rules with accounting/legal review before M1/M3. |
| A13 | Transaction and ledger timestamps are stored as UTC instants; business dates and fiscal periods preserve the applicable entity/user timezone and calendar semantics. | Validate date-only versus instant handling before M1/M5. |
| A14 | No bank connectivity, open-banking aggregation, automatic tax filing or regulated investment execution is in the initial scope unless separately approved. | Prevent implied availability in UX and marketing. |
| A15 | Financial records are private by default; cross-workspace access is denied unless an explicit role and membership grant permits it. | Security review and authorization tests required before M5/M6. |
| A16 | The product is a financial recordkeeping and decision-support tool, not a bank, custodian, tax authority or licensed accounting/audit firm. | Legal counsel to review claims, disclaimers and jurisdictional obligations. |
| A17 | Provider comparisons in this design are preliminary selection research. Prices, country eligibility, IRR support, policy and terms can change. | Re-check official provider documentation and obtain written confirmation before procurement. |
| A18 | App lock is a local privacy control layered over authenticated sessions, not a replacement for server authentication. | Validate platform capabilities and recovery behavior before M2. |
| A19 | Data export and backup are user-initiated, permission-checked and auditable; restore is validated before applying and never silently overwrites newer data. | Define retention, encryption and conflict behavior before M7. |
| A20 | Trial duration, plan limits, pricing, grace periods and refund policy are not fixed in this design. | Product/legal/finance approval required before M8. |
| A21 | Country and tax identifiers are validated against country-specific registries/rules where available; unsupported or unverified jurisdictions are clearly flagged rather than falsely accepted as verified. | Legal/tax validation required before business invoicing in each country. |
| A22 | Web and Android are the initial client surfaces; Android packaging may use TWA or Capacitor after technical and store-policy validation. | Choose wrapper after capability, offline, deep-link, billing and Play policy review. |
| A23 | Existing visual baseline is retained as the starting point: light-blue gradient, translucent white cards, rounded corners, bottom navigation and central gradient AI action. | Validate against existing UI and accessibility contrast; design system may refine but not gratuitously replace. |
| A24 | No feature may ship as a dead or inert control. Every interactive control must map to a local action or documented API operation and automated test identifier. | Enforced by button inventory and milestone E2E coverage. |

## Document map and status

| Path | Purpose | Status |
|---|---|---|
| `00-index.md` | Index, assumptions, completeness and coverage ledger | Updated; final audit pending |
| `01-product-brief.md` | Personas, goals, non-goals, product principles | Drafted |
| `02-information-architecture.md` | Route map, workspace model, navigation | Drafted |
| `03-screens/*.md` | Route-specific screen specifications and UI states | Drafted; route/control reconciliation pending |
| `04-button-inventory.csv` | Control-level action and test inventory | Expanded initial inventory; final UI audit pending |
| `05-flows.md` | End-to-end user journeys | Drafted |
| `06-data-model.md` | Entities, fields, constraints and indexes | Drafted |
| `07-api-spec.md` | API contracts, auth, errors, pagination, idempotency | Drafted |
| `08-localization.md` | Country, language, calendar, currency, tax-ID strategy | Drafted |
| `09-accounting-spec.md` | Ledger, accounting methods, invoices, tax and reports | Drafted |
| `10-security-privacy.md` | Threat model, controls, permissions, privacy requests | Drafted |
| `11-design-system.md` | Brand, tokens, components, themes and accessibility | Drafted |
| `12-notifications-and-email.md` | Push, email, provider abstraction and templates | Drafted |
| `13-help-and-tutorial-content.md` | Help center and six-step fa/en onboarding tutorial | Drafted |
| `14-legal-drafts.md` | Terms, privacy, cookies and refund drafts | Drafted |
| `15-qa-plan.md` | Test matrix, acceptance, accessibility and performance | Drafted |
| `16-release-plan.md` | Milestones, dependencies, risk and entity decision table | Drafted |
| `17-play-store-readiness.md` | Android packaging and store readiness checklist | Drafted |\n| `18-provider-evaluation.md` | Email, FX and payment provider comparisons and state machine | Drafted; vendor eligibility remains unverified |

## Stage 1 completeness gates

The following are release gates for design approval. A gate is not considered complete merely because a file exists.

| Gate | Evidence required | Current status |
|---|---|---|
| Every screen has all required states | Route-specific specs cover loading, empty, error, offline, no-permission, long text, RTL/LTR, light/dark, 360px and 412px | Drafted; final QA review pending |
| Every visible control is inventoried | Each interactive control appears in `04-button-inventory.csv` with stable screen/control IDs | Expanded inventory; compare against implementation and final screen designs |
| Every inventory row has an action and test | API endpoint or local action, preconditions, validation, success/error result, a11y label and test ID populated | Populated for listed rows; verify all controls and API naming before approval |
| No TBD / coming soon controls | Unsupported features are omitted or explicitly disabled with reason; no fake affordances | Pending full screen review |
| Assumptions are explicit | All unknowns are recorded as A-numbers here and referenced by dependent specs | Initial register created |
| Coverage matrix | Screen × state matrix completed for every route | Route specs drafted; matrix still requires final audit |
| API/data consistency | Every API operation maps to data model and authorization rule | Pending specs |
| Accounting integrity | Ledger invariants, immutable issued documents, multi-currency provenance | Pending accounting spec |
| Country/entity readiness | Payment, tax, privacy, hosting and Play dependencies recorded | Pending release plan |

### Required state vocabulary

Every screen specification must explicitly address: loading, empty, error, offline, no-permission, long text/overflow, RTL, LTR, light theme, dark theme, 360px viewport and 412px viewport. Where a state is not meaningful (for example, empty state on a static legal page), the spec must state why and define the closest relevant behavior rather than leaving it blank.

### Coverage matrix

Route-specific specifications have been drafted for the groups below. `D` = addressed in route spec; final visual/QA verification remains required; `N/A` must include a reason in the screen document.

| Screen / route group | Loading | Empty | Error | Offline | No permission | Long text | RTL/LTR | Light/dark | 360/412 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Splash / welcome / auth | D | D | D | D | D | D | D | D | D |
| Personal home / overview | P | P | P | P | P | P | P | P | P |
| Transactions / transaction detail | P | P | P | P | P | P | P | P | P |
| Accounts / account detail | P | P | P | P | P | P | P | P | P |
| Budgets / budget detail | P | P | P | P | P | P | P | P | P |
| Goals / goal detail | P | P | P | P | P | P | P | P | P |
| Analytics / reports | P | P | P | P | P | P | P | P | P |
| Business workspace / company switcher | P | P | P | P | P | P | P | P | P |
| Customers / vendors | P | P | P | P | P | P | P | P | P |
| Invoices / invoice detail | P | P | P | P | P | P | P | P | P |
| Payments / receipts | P | P | P | P | P | P | P | P | P |
| Ledger / chart of accounts | P | P | P | P | P | P | P | P | P |
| Business reports / tax | P | P | P | P | P | P | P | P | P |
| Team / roles / audit log | P | P | P | P | P | P | P | P | P |
| Notifications / help / tutorial | P | P | P | P | P | P | P | P | P |
| Settings / security / data | P | P | P | P | P | P | P | P | P |
| Subscription / checkout | P | P | P | P | P | P | P | P | P |

## Source-of-truth and change policy

- The repository's current implementation is the baseline to inspect; this design does not assert that an existing feature is complete or production-ready.
- New docs must not silently authorize code changes.
- Stage 2 begins only after the user approves the completed design.
- Each build milestone requires its own explicit approval, a pre-change HEAD/commit report, small commits, tests, CI and preview verification, then a stop for user review.
- Never modify `main`; never force-push; never rewrite history.
- All Play Store requirements are subject to **verify against current Play policy** at the time of submission.
