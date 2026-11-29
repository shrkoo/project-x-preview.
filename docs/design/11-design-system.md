# 11 — Design system

## Brand
Name: Homa AI / هما AI. Persian slogan «هوشمندی در هر تصمیم مالی»; English “Intelligence in every financial decision”. Wordmark combines a clear bilingual-safe logotype with a simple geometric Homa-inspired abstract mark; avoid culturally or religiously loaded iconography. Splash uses restrained light-blue gradient and mark, no fake loading progress.

## Visual direction
Retain existing baseline: light-blue gradient, translucent white cards, rounded corners, bottom navigation and central gradient AI action. Refine with consistent spacing, typography, elevation and accessibility. Light mode uses pale neutral canvas, white/translucent surfaces, blue primary; dark mode uses deep slate canvas and opaque elevated surfaces rather than low-contrast transparency.

## Tokens (initial proposal)
- Color: primary #347FC2; primary-deep #245B8A; accent #5B9FE2; canvas-light #F4F8FC; surface-light #FFFFFF; canvas-dark #101923; surface-dark #192635; text-light #172B3A; text-dark #F2F6FA; muted #64798B; success #198754; warning #A96512; danger #B42332; border semantic tokens.
- Typography: Persian-friendly system fallback with tested Persian font; Latin UI sans stack. Use 14–16px body, 12px metadata, 20–28px page titles; line height 1.5–1.75 for Persian.
- Spacing: 4px base; scale 4,8,12,16,20,24,32,40,48.
- Radius: 10,14,18,24 and pill.
- Shadows: subtle elevation only; dark mode uses border and tonal elevation.
- Motion: 120–220ms transitions; respect prefers-reduced-motion; no essential information conveyed only by animation.

## Components
Buttons (primary/secondary/tertiary/destructive), icon buttons with labels, text/email/password/amount inputs, selects, date pickers, segmented controls, cards, list rows, tables, badges, charts, bottom sheets, dialogs, toasts, skeletons, empty/error/offline/no-permission states, workspace switcher, currency amount, invoice preview, permission-aware action menu.

## Interaction and accessibility
WCAG 2.2 AA target. 44×44 CSS px touch targets; visible focus; semantic landmarks; keyboard navigation; accessible names; error association; no color-only status; contrast checks; screen reader chart summaries; chart data table alternative. Bidi-safe amounts and IDs. Tooltips are supplementary, not required for action discovery.

## Navigation
Mobile bottom nav with central gradient AI action; center action opens contextual assistant/command panel and never silently executes writes. Desktop sidebar. Keep active workspace visible. Use Lucide-style consistent stroke icons; no emoji as UI icons.

## Responsive and themes
360/412px mobile baselines, tablet and desktop breakpoints; avoid fixed-height content; safe-area inset support; forms scroll above keyboard. Theme system uses semantic tokens and system preference with user override.