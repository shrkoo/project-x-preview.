# Settings, security, export, backup and restore

Routes: `/settings`, `/settings/profile`, `/settings/region`, `/settings/security`, `/settings/data`. Profile and regional preferences, theme, app lock, notifications, session logout, export, backup/restore and account deletion. Stored overrides win over country defaults.

States: loading settings skeleton; empty state only for unset optional fields; errors retain prior saved value and retry; offline local-only preferences may be staged, remote security/data actions disabled; no-permission hides company administration and requires recent auth for destructive actions; long legal/help text wraps; RTL/LTR; light/dark; 360/412 settings groups stack. Restore always previews conflicts and requires reauthentication and explicit confirmation.