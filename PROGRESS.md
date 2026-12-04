# Homa AI preview implementation progress

Scope: `shrkoo/project-x-preview.` / `work/homa-ai-independent-site` only. Production Pages site `https://homa-ai.pages.dev` and production data must remain untouched.

## Baseline audit — 2026-12-05

### Already present in the inspected branch
- Assistant UI is implemented in `app/components/NovyraAssistantCenter.tsx`; it already has temporary-chat state, a temporary intro/settings flow, streaming chat, attachment pickers, microphone dictation, accounting suggestions, consent state, quota notices, and mobile layout CSS.
- Preview Worker is configured as `homa-ai-preview-api` in `workers/api/wrangler.preview.toml`, with a separate preview D1 database.
- Worker code reads `GROQ_API_KEY` only from its server environment. Health diagnostics expose only a boolean presence flag, not the secret.
- The Worker already has Groq chat streaming, Groq speech-to-text, image input, deep-thinking model selection, PDF text extraction, Tehran-day usage records, a five-file daily cap, and a three-request deep-thinking cap.
- Financial consent is stored per account in D1 and checked again at the Worker boundary. Neutral temporary mode strips financial context and saved personalization from the system prompt.
- Fifteen Persian accounting suggestion candidates exist, with a three-item selector.
- Existing automated tests include assistant, privacy, financial consent, finance, money, auth and regional settings checks.

### Gaps / risks found in source review
- Temporary-chat requests are marked `temporary: true`; the current code path needs an end-to-end regression check to prove regular and temporary conversations remain correctly separated and never enter persistent history.
- The daily document/deep-thinking counters are incremented before attachment processing and model completion. A later validation/provider failure can consume quota despite no successful result; this needs a reservation/refund design and concurrency-safe tests.
- PDF page counting uses a lightweight PDF token scan; encrypted, malformed, object-stream and unusual PDFs may not be counted reliably. The Worker currently rejects unknown page counts, but this is not a full PDF parser.
- The current preview branch README explicitly says Google sign-in is a placeholder until OAuth credentials/callbacks are configured. Google OAuth cannot be claimed verified without provider configuration and an end-to-end login.
- The branch contains model/diagnostic metadata fields; confirm user-visible responses never expose model names.
- Actual latency targets (TTFT under 2 seconds and simple answer under 5 seconds) cannot be guaranteed from source alone; record real preview timings under representative network/provider conditions.
- No `PROGRESS.md` existed at the start of this work.

## Execution log

### Stage 0 — baseline inspection
- [x] Confirmed target repository and branch by fetching branch files.
- [x] Confirmed the last known Cloudflare Pages deployment belongs to `work/homa-ai-independent-site`.
- [x] Confirmed the fixed branch alias currently reported by Cloudflare: `https://work-homa-ai-independent-sit.homa-ai.pages.dev`.
- [x] Confirmed the preview Worker config points to the preview D1 database, not production.
- [ ] Run baseline automated tests and capture their results.
- [ ] Inspect and repair the gaps above in isolated stages.
- [ ] Publish and smoke-test each code stage on the fixed preview alias.
- [ ] Verify responsive widths 360, 393 and 430 px, auth flows, attachments, quota rollback, consent isolation and temporary-chat non-persistence.

### Known external configuration blockers
- Google OAuth remains unverified until valid OAuth client credentials and exact redirect/origin allowlists are configured.
- Email reset/verification delivery requires a configured working email provider and verified sender; do not infer success from local tests.
- Do not put provider secrets in Git, logs, client bundles, or this file.

## Status vocabulary
- **PASS**: tested against the current preview deployment.
- **FAIL**: tested and failed; root cause recorded.
- **BLOCKED**: requires external credentials/provider configuration or unavailable runtime access.
- **NOT TESTED**: not yet executed. Never report these as complete.
