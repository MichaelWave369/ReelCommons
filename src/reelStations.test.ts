import { describe, expect, it } from 'vitest'
import { ARCHIVE_CHANNELS } from './reelBroadcast'
import { ARCHIVE_REGISTRY_SCHEMA } from './reelArchive'
import { STATION_CATALOG_SCHEMA, REEL_STATIONS, EMPTY_STATION_CATALOG,
  parseStationCatalog, compileStationLineup } from './reelStations'
import { tuneSchedule } from './reelSchedule'
import { auditCheckedInPlayback } from './playbackTrustGate'
const review = (id: string) => ({ assetId: id, identifier: 'fixture_' + id, filename: 'demo.mp4',
  title: 'Synthetic ' + id, creator: 'Fixture', attribution: 'Fixture credit', licenseEvidence: 'Synthetic evidence',
  reviewer: 'Fixture reviewer', reviewedAtMs: 10000, expiresAtMs: 20000,
  territories: ['US'], decision: 'approved', mode: 'scheduled-direct-stream' })
const registry = () => ({ schema: ARCHIVE_REGISTRY_SCHEMA, revision: 'r1',
  entries: [review('a'), review('b')], playbackAuthorized: false, publicationAuthorized: false })
const program = (id: string) => ({ channel: 54, category: 'computing', assetId: id,
  identifier: 'fixture_' + id, filename: 'demo.mp4', durationMs: 1000, durationEvidence: 'Synthetic measurement' })
const catalog = () => ({ schema: STATION_CATALOG_SCHEMA, programs: [program('a'), program('b')],
  playbackAuthorized: false, publicationAuthorized: false })
describe('The Twelve Stations', () => {
  it('retains all twelve reserved IDs and labels with no on-air claims or fabricated catalog', async () => {
    expect(REEL_STATIONS.map(s => ({ channel: s.channel, name: s.name }))).toEqual(ARCHIVE_CHANNELS)
    expect(new Set(REEL_STATIONS.map(s => s.category)).size).toBe(12)
    const result = await compileStationLineup(EMPTY_STATION_CATALOG, registry(), 'US', 10000, 20000)
    expect(result).toHaveLength(12)
    expect(result?.every(s => s.status === 'empty' && s.schedule === null && !s.onAir)).toBe(true)
    expect(auditCheckedInPlayback().status).toBe('code-consistent')
  })
  it('compiles only explicitly assigned programs in editorial order', async () => {
    const r = registry()
    const result = await compileStationLineup(catalog(), r, 'US', 10000, 20000)
    expect(result?.filter(s => s.status === 'planned').map(s => s.channel)).toEqual([54])
    const station = result?.find(s => s.channel === 54)
    expect(station).toMatchObject({ programCount: 2, onAir: false })
    expect(await tuneSchedule(station?.schedule, r, 'US', 11000)).toMatchObject({ assetId: 'b', offsetMs: 0,
      playbackAuthorized: false, publicationAuthorized: false })
  })
  it('rejects mismatched identity, category, duration, routes and authority claims', () => {
    for (const patch of [{ channel: 50 }, { category: 'space' }, { identifier: 'different' },
      { filename: 'different.mp4' }, { durationMs: 0 }, { durationMs: 86400001 },
      { durationEvidence: '' }, { mediaUrl: 'https://example.org' }]) {
      expect(parseStationCatalog({ ...catalog(), programs: [{ ...program('a'), ...patch }] }, registry())).toBeNull()
    }
    expect(parseStationCatalog({ ...catalog(), playbackAuthorized: true }, registry())).toBeNull()
    expect(parseStationCatalog({ ...catalog(), programs: [program('a'), program('a')] }, registry())).toBeNull()
    expect(parseStationCatalog({ ...catalog(), programs: [program('a'),
      { ...program('a'), channel: 62, category: 'eclectic', durationMs: 2000 }] }, registry())).toBeNull()
  })
  it('blocks an entire station for revocation, expiry or incompatible territory', async () => {
    for (const patch of [{ decision: 'revoked' }, { expiresAtMs: 19999 }, { territories: ['GB'] }]) {
      const r = { ...registry(), entries: [review('a'), { ...review('b'), ...patch }] }
      const result = await compileStationLineup(catalog(), r, 'US', 10000, 20000)
      expect(result?.find(s => s.channel === 54)).toMatchObject({ status: 'blocked', schedule: null })
    }
    expect(await compileStationLineup(catalog(), registry(), 'US', 20000, 10000)).toBeNull()
  })
})
