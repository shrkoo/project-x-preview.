# Team, invitations and audit log

Routes: `/business/team`, `/business/audit-log`. Owner/Admin can invite eligible roles; invitations expire and are revocable. Role changes require confirmation and are audited. External auditor access is time-bound and read-only.

States: loading member skeleton; empty first invite; error keeps invite draft; offline blocks invite/role changes and shows cached members as stale; no-permission displays role explanation; long email/name wraps; RTL/LTR email and IDs remain LTR; light/dark; 360/412 member rows stack with actions in accessible menu. Every operation rechecks permission server-side.