# 03 — Screen specifications: shared, settings and subscription

Routes: notifications, help/tutorial, settings/profile/region/security/data, subscription/checkout/receipts, legal pages.

## Notifications
Inbox with read/unread, category, timestamp and deep link. Push/email preferences are separate and consent-aware. Mark-read and mark-all-read are idempotent. Deep links re-check authorization.

## Help and six-step tutorial
Searchable help articles and localized tutorial. Tutorial steps: workspace choice; regional preferences; create account; record first transaction; create budget/goal; review insights and privacy/export. Persist step completion but allow replay and skip.

## Settings
Profile; language/country/currency/calendar/digits/week start/timezone; theme; security/app lock; notifications; data export/backup/restore; subscription; legal; account deletion. Stored explicit preferences override country defaults. No currency conversion when changing display preference.

## Subscription
Show plan, entitlement, renewal date, billing source and receipt history. Payment state machine is server-authoritative. Cancel/restore actions must reflect provider capabilities. Do not expose an external gateway checkout in Play-distributed build; **verify against current Play policy**.

## Legal pages
Readable static pages with version/effective date, locale, print support and back navigation. Legal drafts are not final legal advice and require counsel review.

## Required states
- Loading: skeleton list/plan details.
- Empty: no notifications/help results/receipts; useful empty copy and clear filters.
- Error: retry, provider status and support reference; no raw stack traces.
- Offline: cached help/legal/settings readable; remote changes visibly pending or disabled.
- No permission: team-specific settings and subscription owner-only actions hidden or denied.
- Long text: article content, legal text and plan descriptions wrap; search result snippets clamp accessibly.
- RTL/LTR: content direction follows language; URLs, codes and email remain LTR.
- Light/dark: legal content and receipts retain contrast.
- 360/412: stacked settings groups, bottom sheet controls and safe-area handling.