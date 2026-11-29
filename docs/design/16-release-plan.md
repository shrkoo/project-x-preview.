# 16 — Release plan

## Milestones
| Milestone | Scope | Dependencies / gate |
|---|---|---|
| M1 | Brand, splash, i18n, formatting, regional settings, theme | Design approval; preserve stored settings and current money semantics |
| M2 | Existing auth integration, onboarding, app lock, help/tutorial | Explicit auth milestone approval; provider contract audit |
| M3 | Personal transactions, accounts, budgets, goals, analytics | M1/M2; money and FX rules |
| M4 | Complete settings and profile/security/data preferences | M1/M2 |
| M5 | Business workspace, company, contacts, invoices, ledger, reports | Accounting/tax/legal review; invoice sequence and data model |
| M6 | Team, roles, audit log | M5; security/permission review |
| M7 | Export, backup/restore, notifications | Data protection and retention review |
| M8 | Subscription and payment abstraction | Legal entity, gateway eligibility, tax, refund terms |
| M9 | Hardening: accessibility, performance, security, E2E | All prior milestones |
| M10 | Android packaging and Play readiness | Wrapper decision, signing, policy and billing review |

Each milestone is separately approved, implemented in small commits, tested, CI green and preview verified. Stop after each milestone for user approval. Never modify main or force-push.

## Entity-country decision table
| Decision area | Depends on entity country? | Why / validation required |
|---|---|---|
| Payment gateway merchant account | **Yes — blocking** | Onboarding, beneficial ownership, bank settlement, supported currencies, sanctions and prohibited business rules vary. Confirm directly with provider. |
| Google Play developer account | **Yes — blocking** | Developer registration, payments profile, payout banking, identity/tax verification and country-specific distribution eligibility. **Verify against current Play policy.** |
| Tax invoices / VAT / GST / withholding | **Yes — blocking** | Required invoice fields, numbering, tax rates, e-invoicing, retention and filing differ by jurisdiction. |
| Data hosting / residency | **Yes — blocking** | Privacy, financial-sector and cross-border transfer requirements may constrain region, processor and backup locations. |
| Privacy law / controller obligations | **Yes — blocking** | Applicable rights, lawful bases, notices, breach deadlines, DPA and representative requirements vary. |
| Consumer subscription / refund law | **Yes — blocking** | Renewal consent, cancellation, cooling-off, refund and price disclosure obligations vary. |
| Email/FX vendor account | **Potentially** | Vendor sanctions, billing and data transfer terms may exclude or constrain entity/operating countries. |
| Accounting chart and fiscal year | **Yes** | Local GAAP/statutory reporting and tax mapping depend on jurisdiction; keep neutral core plus local templates. |

## Risk register
- **R1 Entity not registered:** blocks payment procurement, legal notices, tax invoices and store setup. Mitigation: defer provider commitment and use sandbox/mock adapters only.
- **R2 Sanctions/provider restrictions:** risk of service denial or unlawful use. Mitigation: legal screening and written provider eligibility; do not route around restrictions.
- **R3 IRR rate ambiguity:** misleading converted totals. Mitigation: multiple market labels, manual rates, transaction snapshots and no default “official” assumption.
- **R4 Accounting compliance:** wrong invoice/tax behavior. Mitigation: local accountant/legal review before issuing statutory documents.
- **R5 Data loss/corruption:** financial trust loss. Mitigation: backups, restore drills, immutable ledger and reconciliation.
- **R6 Tenant isolation failure:** severe confidentiality breach. Mitigation: server authorization and cross-tenant E2E.
- **R7 Play policy change:** rejection or suspension. Mitigation: policy checklist revalidated before each submission; **verify against current Play policy**.

## Rollout order
1. Iran-first personal and business discovery/pilot after local legal/payment/data review.
2. International readiness by country, not blanket global launch; each country requires payment, tax, privacy, localization and support gate.
3. Expand only after country-specific checklist is signed off.