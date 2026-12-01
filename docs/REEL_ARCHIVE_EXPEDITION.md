# REEL Rewind 02: Archive Expedition

Phase 02 adds offline discovery and a review-record contract. No real media is approved or on air.

- Discovery creates deliberate Internet Archive advanced-search links for seven fixed topics. The caller may supply a bounded JSON search response; the adapter accepts at most 50 results, deduplicates identifiers, limits fields, and treats metadata and license hints as unverified. It does not issue requests.
- REEL_ARCHIVE_REGISTRY_V1 is a bounded, exact-key registry with a revision and source-bound human review records: Internet Archive item ID and exact MP4/WebM filename, opaque asset ID, creator, attribution, evidence, reviewer, validity period, territories, decision, and scheduled-direct-stream mode.
- The inspector reports recorded approval, denial, revocation, expiry, future review, unknown, territory block or invalid input. Duplicate IDs or exact source pairs invalidate the entire registry. A recorded approval is only a structural claim, not an authenticated review or a legal determination. Country codes are syntactic two-letter values; a future trusted service must establish actual territory.
- No direct media route is emitted, no Jellyfin or private source intake, no scraping or playback, no changes to RCTV 001–050. Both authority flags are always false. Imported metadata and review text must be rendered as plain text, never trusted markup.
- Human review must independently examine the exact media, license applicability, provenance, attribution, local law, source terms, territorial rights and revocation before creating a trusted, release-pinned registry. The next phase must bind schedules to a reviewed registry version and keep playback disabled until an independent trusted playback gate exists.

Tests use synthetic records only. Actual Internet Archive endpoint behavior, rights, availability, file duration, CORS, source policy and seekability are not verified in this phase. The Theater consumer and guide are future phases.
