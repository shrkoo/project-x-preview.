# Notifications, help and tutorial

Routes: `/notifications`, `/help`, `/help/:slug`. Notification inbox is source of truth; push/email toggles are separate. Help supports search and six-step localized tutorial. Deep links recheck authorization.

States: loading list/article skeleton; empty inbox and no search results differentiated; errors retry; offline cached help and notification history marked stale; no-permission for company-specific content; long articles reflow and headings remain navigable; RTL/LTR article direction and code snippets isolated; light/dark; 360/412 content width readable and controls reachable.