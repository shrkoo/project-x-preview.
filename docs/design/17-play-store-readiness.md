# 17 — Play Store readiness

Every policy item below must be rechecked at implementation and submission time: **verify against current Play policy**.

## Android wrapper
Evaluate TWA versus Capacitor against offline behavior, push, deep links, file upload/download, app lock/biometrics, OAuth redirects, accessibility, performance and billing. Document choice before M10. Preserve one product UI and avoid a parallel Android-only feature implementation.

## Build and signing
- Signed Android App Bundle (AAB), release keystore managed outside repo and CI secrets.
- Reproducible versioning, release notes, mapping/symbol files and rollback strategy.
- Test fresh install, upgrade, data migration, low storage, offline and supported Android versions.
- Target API level and SDK requirements: **verify against current Play policy**.

## Billing
- In Play-distributed build, Google Play Billing is the only subscription purchase route as specified by A6.
- No web/Iranian gateway checkout deep link or alternate purchase CTA inside Play build unless a documented policy exception applies; **verify against current Play policy**.
- Validate purchase tokens server-side, acknowledge purchases, process RTDN/webhooks, restore purchases, handle grace period/account hold/refund/revocation and subscription changes.
- Entitlements are server-authoritative; client purchase success is not enough.
- Web and non-Play distribution may use eligible gateway adapters subject to law and provider contracts; keep channel policy enforcement server-side.

## Store listing and declarations
- Persian and English listing, screenshots, app icon, feature graphic, accurate descriptions and support contact.
- Privacy policy URL publicly accessible and matching actual data handling.
- Data Safety form accurately lists collection, sharing, security and deletion.
- Content rating questionnaire and target audience/children declarations.
- Account deletion in-app and a functional web deletion URL where required; **verify against current Play policy**.
- App access instructions for reviewers; disclose login and gated features.
- Permissions only when needed; explain sensitive access and minimize scope.
- Financial functionality descriptions must not imply regulated services the product does not provide.
- Ads declaration, news/health/financial declarations if applicable; **verify against current Play policy**.
- Regional availability and country restrictions aligned with legal entity, payments and sanctions obligations.

## Release gate
No submission until policy checklist is revalidated, billing test tracks pass, privacy/data declarations match implementation, deletion flow is tested, signed AAB verified, crash/performance/accessibility gates pass and legal review is complete.