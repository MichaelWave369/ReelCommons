// Phase 02: offline discovery and human-review record inspection.
export const ARCHIVE_REGISTRY_SCHEMA = 'REEL_ARCHIVE_REGISTRY_V1' as const
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))
const bounded = (v: unknown, limit: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= limit &&
  !/[\u0000-\u001f\u007f]/.test(v)
const identifier = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(v)
const assetId = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,95}$/.test(v)
const filename = (v: unknown): v is string =>
  bounded(v, 180) && /^[A-Za-z0-9][A-Za-z0-9._ -]*\.(mp4|webm)$/i.test(v)
const timestamp = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 4102444800000
const territory = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Z]{2}$/.test(v)

export type ArchiveCandidate = {
  identifier: string; title: string; creator: string; licenseHint: string
  itemPage: string; reviewRequired: true; playbackAuthorized: false
}
export const ARCHIVE_SEARCH_TOPICS = Object.freeze([
  'retro television', 'classic animation', 'computer history', 'astronomy',
  'public access television', 'silent film', 'video game history',
] as const)
// A link for a deliberate visit, not a fetch or a player route.
export function archiveSearchUrl(topic: unknown): string | null {
  if (typeof topic !== 'string' || !ARCHIVE_SEARCH_TOPICS.some(t => t === topic)) return null
  const query = new URLSearchParams({ q: 'mediatype:movies AND "' + topic + '"',
    'fl[]': 'identifier', rows: '50', output: 'json' })
  query.delete('fl[]')
  for (const field of ['identifier', 'title', 'creator', 'licenseurl', 'mediatype']) query.append('fl[]', field)
  return 'https://archive.org/advancedsearch.php?' + query.toString()
}
// Only bounded, well-formed movies from a supplied search response. All license
// metadata is a hint, not permission. No media URLs are emitted by discovery.
export function parseArchiveDiscovery(value: unknown): ArchiveCandidate[] | null {
  if (!object(value) || !object(value.response) || !Array.isArray(value.response.docs) ||
      value.response.docs.length > 50) return null
  const output: ArchiveCandidate[] = []
  const seen = new Set<string>()
  for (const doc of value.response.docs) {
    if (!object(doc) || doc.mediatype !== 'movies' || !identifier(doc.identifier) ||
        !bounded(doc.title, 240) || seen.has(doc.identifier)) continue
    seen.add(doc.identifier)
    output.push({ identifier: doc.identifier, title: doc.title,
      creator: bounded(doc.creator, 240) ? doc.creator : 'Unknown',
      licenseHint: bounded(doc.licenseurl, 500) ? doc.licenseurl : 'Not supplied',
      itemPage: 'https://archive.org/details/' + encodeURIComponent(doc.identifier),
      reviewRequired: true, playbackAuthorized: false })
  }
  return output
}

export type ArchiveReview = {
  assetId: string; identifier: string; filename: string; title: string
  creator: string; attribution: string; licenseEvidence: string
  reviewer: string; reviewedAtMs: number; expiresAtMs: number
  territories: string[]; decision: 'approved' | 'denied' | 'revoked'
  mode: 'scheduled-direct-stream'
}
export type ArchiveRegistry = {
  schema: typeof ARCHIVE_REGISTRY_SCHEMA; revision: string; entries: ArchiveReview[]
  playbackAuthorized: false; publicationAuthorized: false
}
const reviewKeys = ['assetId', 'identifier', 'filename', 'title', 'creator', 'attribution',
  'licenseEvidence', 'reviewer', 'reviewedAtMs', 'expiresAtMs', 'territories', 'decision', 'mode']
export function parseArchiveRegistry(value: unknown): ArchiveRegistry | null {
  if (!object(value) || !exact(value, ['schema', 'revision', 'entries', 'playbackAuthorized', 'publicationAuthorized']) ||
      value.schema !== ARCHIVE_REGISTRY_SCHEMA || !assetId(value.revision) ||
      value.playbackAuthorized !== false || value.publicationAuthorized !== false ||
      !Array.isArray(value.entries) || value.entries.length > 512) return null
  const entries: ArchiveReview[] = []
  const ids = new Set<string>(), sources = new Set<string>()
  for (const r of value.entries) {
    if (!object(r) || !exact(r, reviewKeys) || !assetId(r.assetId) ||
        !identifier(r.identifier) || !filename(r.filename) ||
        !bounded(r.title, 240) || !bounded(r.creator, 240) || !bounded(r.attribution, 500) ||
        !bounded(r.licenseEvidence, 1000) || !bounded(r.reviewer, 120) ||
        !timestamp(r.reviewedAtMs) || !timestamp(r.expiresAtMs) || r.expiresAtMs <= r.reviewedAtMs ||
        !Array.isArray(r.territories) || r.territories.length < 1 || r.territories.length > 250 ||
        !r.territories.every(territory) || new Set(r.territories).size !== r.territories.length ||
        (r.decision !== 'approved' && r.decision !== 'denied' && r.decision !== 'revoked') ||
        r.mode !== 'scheduled-direct-stream') return null
    const source = r.identifier + '/' + r.filename
    if (ids.has(r.assetId) || sources.has(source)) return null
    ids.add(r.assetId); sources.add(source)
    entries.push({ assetId: r.assetId, identifier: r.identifier, filename: r.filename,
      title: r.title, creator: r.creator, attribution: r.attribution,
      licenseEvidence: r.licenseEvidence, reviewer: r.reviewer, reviewedAtMs: r.reviewedAtMs,
      expiresAtMs: r.expiresAtMs, territories: [...r.territories], decision: r.decision, mode: r.mode })
  }
  return { schema: ARCHIVE_REGISTRY_SCHEMA, revision: value.revision, entries,
    playbackAuthorized: false, publicationAuthorized: false }
}
export type ArchiveReviewStatus = 'invalid' | 'unknown' | 'denied' | 'revoked' |
  'not-yet-valid' | 'expired' | 'territory-blocked' | 'recorded-approval'
// The result describes a record, not authenticated permission. No playback URL,
// authority grant or automatic release even for a recorded approval.
export function inspectArchiveReview(value: unknown, id: unknown, nowMs: unknown, country: unknown):
  { status: ArchiveReviewStatus; playbackAuthorized: false; publicationAuthorized: false } {
  const registry = parseArchiveRegistry(value)
  let status: ArchiveReviewStatus = 'invalid'
  if (registry && assetId(id) && timestamp(nowMs) && territory(country)) {
    const r = registry.entries.find(e => e.assetId === id)
    status = !r ? 'unknown' : r.decision === 'revoked' ? 'revoked' :
      r.decision === 'denied' ? 'denied' : nowMs < r.reviewedAtMs ? 'not-yet-valid' :
      nowMs >= r.expiresAtMs ? 'expired' : !r.territories.includes(country) ?
      'territory-blocked' : 'recorded-approval'
  }
  return { status, playbackAuthorized: false, publicationAuthorized: false }
}
