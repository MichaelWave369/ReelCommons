import { describe, expect, it } from 'vitest'
import { ARCHIVE_REGISTRY_SCHEMA, archiveSearchUrl, parseArchiveDiscovery, parseArchiveRegistry, inspectArchiveReview } from './reelArchive'
import { auditCheckedInPlayback } from './playbackTrustGate'
const entry = () => ({ assetId: 'fixture_a', identifier: 'test_item', filename: 'demo.mp4',
  title: 'Synthetic fixture', creator: 'Test creator', attribution: 'Test credit',
  licenseEvidence: 'Synthetic evidence only', reviewer: 'Fixture reviewer',
  reviewedAtMs: 100, expiresAtMs: 200, territories: ['US'],
  decision: 'approved', mode: 'scheduled-direct-stream' })
const registry = () => ({ schema: ARCHIVE_REGISTRY_SCHEMA, revision: 'r1',
  entries: [entry()], playbackAuthorized: false, publicationAuthorized: false })
describe('Archive Expedition', () => {
  it('builds bounded deliberate discovery links', () => {
    const url = new URL(archiveSearchUrl('computer history')!)
    expect(url.origin).toBe('https://archive.org')
    expect(url.searchParams.get('q')).toContain('mediatype:movies')
    expect(url.searchParams.getAll('fl[]')).toContain('licenseurl')
    expect(archiveSearchUrl('arbitrary OR *')).toBeNull()
  })
  it('treats even explicit license hints as unreviewed', () => {
    const doc = { identifier: 'test_item', title: 'Test', mediatype: 'movies', licenseurl: 'https://example.org/license' }
    expect(parseArchiveDiscovery({ response: { docs: [doc, doc, { ...doc, identifier: '../bad' }, { ...doc, mediatype: 'texts' }] } })).toEqual([
      { identifier: 'test_item', title: 'Test', creator: 'Unknown', licenseHint: doc.licenseurl,
        itemPage: 'https://archive.org/details/test_item', reviewRequired: true, playbackAuthorized: false },
    ])
    expect(parseArchiveDiscovery({ response: { docs: Array(51).fill(doc) } })).toBeNull()
  })
  it('handles exact validity boundaries and territorial scope without authorization', () => {
    const check = (now: number, country = 'US') => inspectArchiveReview(registry(), 'fixture_a', now, country)
    expect(check(99).status).toBe('not-yet-valid')
    expect(check(100)).toEqual({ status: 'recorded-approval', playbackAuthorized: false, publicationAuthorized: false })
    expect(check(199).status).toBe('recorded-approval')
    expect(check(200).status).toBe('expired')
    expect(check(150, 'GB').status).toBe('territory-blocked')
    expect(inspectArchiveReview(registry(), 'missing', 150, 'US').status).toBe('unknown')
    for (const decision of ['denied', 'revoked']) {
      expect(inspectArchiveReview({ ...registry(), entries: [{ ...entry(), decision }] }, 'fixture_a', 150, 'US').status).toBe(decision)
    }
  })
  it('rejects duplicate/conflicting IDs and sources, route injection, invalid review and authority flags', () => {
    for (const input of [
      { ...registry(), entries: [entry(), { ...entry(), decision: 'revoked' }] },
      { ...registry(), entries: [entry(), { ...entry(), assetId: 'other' }] },
      { ...registry(), playbackAuthorized: true }, { ...registry(), publicationAuthorized: true },
      ...[{ filename: '../x.mp4' }, { filename: 'https://private.test/x.mp4' }, { filename: 'a.m3u8' },
        { mediaUrl: 'https://private.test' }, { identifier: '../bad' }, { reviewer: '' },
        { licenseEvidence: '' }, { expiresAtMs: 100 }, { territories: ['US', 'US'] },
        { territories: ['*'] }, { mode: 'rebroadcast' }].map(patch => ({ ...registry(), entries: [{ ...entry(), ...patch }] })),
    ]) expect(parseArchiveRegistry(input)).toBeNull()
    expect(inspectArchiveReview(registry(), 'fixture_a', NaN, 'US').status).toBe('invalid')
  })
  it('copies entries and preserves the existing trust gate', () => {
    const source = registry()
    const parsed = parseArchiveRegistry(source)!
    source.entries[0].territories.push('GB')
    expect(parsed.entries[0].territories).toEqual(['US'])
    expect(auditCheckedInPlayback().status).toBe('code-consistent')
  })
})
