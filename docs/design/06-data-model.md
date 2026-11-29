# 06 — Data model

## Global conventions
- IDs: opaque UUID/ULID; tenant/workspace IDs are never inferred from untrusted client data.
- Money: integer minor units + ISO 4217 currency code; precision from currency metadata. Display Toman is a presentation rule for IRR contexts, not a separate silently converted stored amount.
- Dates: UTC instants for events; date-only values for invoice dates, fiscal dates and deadlines; store timezone and calendar context where business meaning requires it.
- Soft deletion only where legally and operationally safe; posted ledger records are immutable.
- All mutable records have created_at, updated_at, version, actor_id and workspace scope; sensitive changes add audit events.

## Identity and tenancy
- User(id, provider_subject, email_normalized, display_name, locale, timezone, status).
- Workspace(id, type personal|business, owner_user_id, name, country_code, base_currency, timezone, fiscal_year_start, status).
- Membership(id, workspace_id, user_id, role, status, invited_by, accepted_at, unique(workspace_id,user_id)).
- RoleGrant(id, membership_id, resource, action, scope_json); default role matrix defined in 10.
- Invitation(id, workspace_id, email_normalized, role, token_hash, expires_at, status).

## Personal finance
- FinancialAccount(id, workspace_id, name, type, currency, opening_balance_minor, opening_date, status).
- PersonalTransaction(id, workspace_id, type, amount_minor, currency, occurred_at, business_date, account_id, category_id, description, status, idempotency_key).
- TransferGroup(id, workspace_id, source_account_id, destination_account_id, amount_minor, currency, occurred_at, transaction_pair_ids).
- Category(id, workspace_id nullable for system, name_key, kind, parent_id, archived_at).
- Budget(id, workspace_id, category_id, amount_minor, currency, period, start_date, end_date, rollover_policy).
- Goal(id, workspace_id, name, target_minor, currency, target_date, linked_account_id, status).
- Attachment(id, workspace_id, object_key, mime_type, byte_size, checksum, scan_status, owner_id).

## Business and accounting
- CompanyProfile(id, workspace_id, legal_name, trade_name, registration_country, tax_id_ciphertext, tax_id_status, address_json, fiscal_year_start, invoice_locale).
- Contact(id, workspace_id, kind customer|vendor|both, legal_name, email, tax_id_ciphertext, tax_id_status, address_json, payment_terms).
- ChartAccount(id, workspace_id, code, name, type, parent_id, normal_balance, active).
- JournalEntry(id, workspace_id, entry_number, effective_date, posted_at, source_type, source_id, status, reversal_of_id, memo, created_by).
- JournalLine(id, journal_entry_id, account_id, currency, debit_minor, credit_minor, base_debit_minor, base_credit_minor, fx_rate_id, dimensions_json).
- Invoice(id, workspace_id, contact_id, series, number, status, issue_date, due_date, currency, subtotal_minor, tax_minor, total_minor, immutable_snapshot_json, issued_at, voided_at).
- InvoiceLine(id, invoice_id, description, quantity_decimal, unit_price_minor, tax_code_id, net_minor, tax_minor, gross_minor).
- Payment(id, workspace_id, invoice_id nullable, direction, amount_minor, currency, paid_at, method, reference, fee_minor, idempotency_key, receipt_id).
- CreditNote(id, workspace_id, invoice_id, number, reason, amount_minor, currency, issued_at, snapshot_json).
- TaxCode(id, jurisdiction, code, rate_basis_points, tax_type, effective_from, effective_to).
- FiscalPeriod(id, workspace_id, start_date, end_date, status, closed_by, closed_at).

## Providers and financial metadata
- ProviderConfig(id, workspace_id nullable, provider_type, provider_key, encrypted_secret_ref, enabled, config_version).
- FxRate(id, base_currency, quote_currency, rate_decimal, source_type provider|manual|transaction, provider_name, market_label, captured_at, valid_at, entered_by, note, license_ref).
- TransactionFxSnapshot(id, source_transaction_id, fx_rate_id, rate_decimal, source_currency, target_currency, captured_at, market_label).
- Subscription(id, account_id, plan_id, distribution_channel, provider, provider_subscription_id, state, current_period_start, current_period_end, trial_end, grace_end, canceled_at, version).
- PaymentAttempt(id, subscription_id, provider, provider_payment_id, amount_minor, currency, status, idempotency_key, created_at).
- WebhookEvent(id, provider, provider_event_id, received_at, signature_valid, processed_at, outcome, payload_hash); unique(provider, provider_event_id).
- EmailDelivery(id, template_key, recipient_hash, provider_message_id, status, attempts, last_error_code, created_at).
- AuditEvent(id, workspace_id, actor_id, action, resource_type, resource_id, before_hash, after_hash, ip_hash, occurred_at).

## Constraints and indexes
- Unique invoice sequence per workspace + series + fiscal year + number; allocate in transaction with lock.
- Unique idempotency key per workspace/action or payment attempt scope.
- Unique provider webhook event ID per provider.
- Journal entry must balance debit/credit under configured accounting currency rules before posting.
- Amounts non-negative; direction/type determines debit/credit semantics.
- Foreign keys enforce workspace consistency; composite constraints prevent cross-workspace references.
- Index workspace_id + occurred_at/date; invoice workspace/status/issue_date; contact normalized name/email; journal workspace/effective_date; audit workspace/occurred_at; subscription account/state.
- Encrypt tax IDs and provider secrets; never store raw API secrets in ordinary tables.
