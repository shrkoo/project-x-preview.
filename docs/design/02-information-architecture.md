# 02 — Information architecture

## Route map
- Public: `/` splash/welcome; `/signup`; `/login`; `/forgot-password`; `/reset-password`; `/legal/terms`; `/legal/privacy`; `/legal/cookies`.
- Setup: `/onboarding`; `/app-lock/setup`.
- Personal: `/personal`; `/personal/transactions`; `/personal/transactions/new`; `/personal/transactions/:id`; `/personal/accounts`; `/personal/accounts/:id`; `/personal/budgets`; `/personal/budgets/:id`; `/personal/goals`; `/personal/goals/:id`; `/personal/analytics`.
- Business: `/business`; `/business/companies/new`; `/business/customers`; `/business/vendors`; `/business/invoices`; `/business/invoices/new`; `/business/invoices/:id`; `/business/payments`; `/business/chart-of-accounts`; `/business/journal`; `/business/reports`; `/business/tax`; `/business/team`; `/business/audit-log`.
- Shared: `/notifications`; `/help`; `/help/:slug`; `/settings`; `/settings/profile`; `/settings/region`; `/settings/security`; `/settings/notifications`; `/settings/data`; `/subscription`; `/subscription/checkout`; `/subscription/receipts`.

## Workspace model
- A signed-in account can have one personal workspace and zero or more business workspaces.
- Workspace switcher explicitly changes context; header always displays active context and company name where applicable.
- Personal and business data are separate authorization scopes, query keys, export scopes and audit contexts.
- A company can have multiple members. Membership is company-specific and carries one role plus optional scoped grants.
- Users may be members of multiple companies; switching never implicitly grants access to another company.
- Cross-workspace reports require an explicit aggregation action and disclose which workspaces are included.

## Navigation
Mobile bottom navigation for active workspace: Home, Activity, central gradient AI action, Insights, Settings. Business workspace replaces Activity/Insights destinations with business-relevant routes while retaining a persistent workspace switcher. Central AI action opens a contextual command/assistant surface; it must not perform financial mutations without preview and explicit confirmation. Desktop uses a left navigation rail/sidebar and top workspace/account controls.

## Isolation and deep links
Every business API request carries company context through the authenticated membership scope; server derives/validates authorization and never trusts client-provided company IDs alone. Deep links to records resolve only after membership checks. On denied access, show a generic no-permission screen without leaking record existence.

## IA acceptance
Every route has a screen spec; every control maps to 04-button-inventory.csv; browser back/forward preserves safe navigation; workspace changes clear scoped caches; deep links restore intended route only after authorization.