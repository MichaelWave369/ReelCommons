# Operation REEL Rewind / Broadcast369
Phase 01: planning-only broadcast contract. No channel is on air.

## Shared design
ReelCommons owns programming and the future reviewed asset registry; ReelTheater is a separate consumer. Preserve RCTV CH 001–050 and its playback trust gate. Reserve candidate CH 051–062 in a separate namespace; do not append them to the shipped roster yet.

REEL_BROADCAST_PLAN_V1 contains channel, epochMs (UTC Unix milliseconds), an ordered list of opaque assetId/durationMs pairs, and two mandatory false authority flags. Exact keys, bounded values, no routes, no extra properties. A validated plan is not evidence of rights. All clients resolve the same elapsed time modulo total slot duration, with half-open intervals. Before epoch or invalid input there is no slot. The supported UTC range is 1970 through 2100-01-01. The resolver never fetches media or reads a local clock; callers supply time explicitly.

## Rights gate (future implementation)
A separate reviewed registry must bind each asset ID to exact source, media URL, creator, attribution, license evidence, jurisdiction/territory, permission for this playback/distribution mode, review date and reviewer decision. Unknown, conflicting, expired or revoked entries fail closed. Archive metadata alone is not permission; no private Jellyfin material may enter public programming. No arbitrary URL imports, bypasses of provider policies or remote fetching in phase 01. A later playback adapter must preserve explicit user activation and handle CORS, seekability, timing, unavailable sources and drift honestly.

## Nine phases
1. Shared plan contract and deterministic clock reference (this PR).
2. Archive discovery and reviewed rights registry.
3. Schedule compiler, version pinning, timing and continuity.
4. Rights-cleared twelve-channel programming.
5. Network guide and channel surf.
6. Theater companion and remote controls.
7. Original station IDs and interstitials.
8. Shared viewing and XR integrations.
9. Community programming and explicit original release.

Phase 01 adds tests only for planning, not streaming, rights verification, device compatibility or actual synchronization over a network. Future Theater implementation must use shared versioned fixtures and reject unknown schema versions; no deployment or UI change here.
