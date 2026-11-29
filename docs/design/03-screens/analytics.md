# Personal analytics

Route: `/personal/analytics`. Views: cashflow, category distribution, net worth and budget performance; filters include date, account and currency. Every total identifies currency and period. Multi-currency values are grouped unless a user explicitly selects a rate policy.

States: loading chart skeleton; empty explains no eligible records; error preserves filters and offers retry; offline cached report has as-of time; no-permission denies unauthorized workspace; long labels use accessible truncation and full text; RTL/LTR axes/legends and bidi values; light/dark chart contrast with textual positive/negative labels; 360/412 chart stacks and has table alternative.