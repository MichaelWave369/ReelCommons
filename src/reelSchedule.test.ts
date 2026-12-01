import { describe, expect, it } from 'vitest'
import { BROADCAST_SCHEMA } from './reelBroadcast'
import { ARCHIVE_REGISTRY_SCHEMA } from './reelArchive'
import { compileSchedule, inspectSchedule, tuneSchedule } from './reelSchedule'
import { auditCheckedInPlayback } from './playbackTrustGate'

const plan = () => ({ schema: BROADCAST_SCHEMA, channel: 51, epochMs: 10000,
  slots: [{ assetId: 'a', durationMs: 1000 }, { assetId: 'b', durationMs: 2000 }],
  playbackAuthorized: false, publicationAuthorized: false })
const entry = (id: string) => ({ assetId: id, identifier: 'fixture_' + id,
  filename: 'demo.mp4', title: 'Test ' + id, creator: 'Fixture', attribution: 'Fixture credit',
  licenseEvidence: 'Synthetic only', reviewer: 'Fixture reviewer', reviewedAtMs: 10000,
  expiresAtMs: 20000, territories: ['US', 'GB'], decision: 'approved', mode: 'scheduled-direct-stream' })
const registry = () => ({ schema: ARCHIVE_REGISTRY_SCHEMA, revision: 'r1',
  entries: [entry('a'), entry('b')], playbackAuthorized: false, publicationAuthorized: false })
const compile = () => compileSchedule(plan(), registry(), 'US', 20000)

describe('The Eternal Broadcast', () => {
  it('pins canonical registry content, not just its claimed revision', async () => {
    const r = registry()
    const s = (await compile())!
    expect(s.registrySha256).toMatch(/^[a-f0-9]{64}$/)
    expect(s.cycleMs).toBe(3000)
    r.entries.reverse()
    r.entries[0].territories.reverse()
    expect((await compileSchedule(plan(), r, 'US', 20000))?.registrySha256).toBe(s.registrySha256)
    r.entries[0].title = 'changed'
    expect(await inspectSchedule(s, r, 'US')).toBeNull()
    expect(await inspectSchedule(s, { ...registry(), revision: 'r2' }, 'US')).toBeNull()
  })
  it('requires all records to cover the entire finite schedule window', async () => {
    for (const patch of [{ decision: 'revoked' }, { decision: 'denied' },
      { expiresAtMs: 19999 }, { reviewedAtMs: 10001 }, { territories: ['GB'] }]) {
      expect(await compileSchedule(plan(), { ...registry(), entries: [entry('a'), { ...entry('b'), ...patch }] }, 'US', 20000)).toBeNull()
    }
    expect(await compileSchedule(plan(), { ...registry(), entries: [entry('a')] }, 'US', 20000)).toBeNull()
    expect(await compileSchedule(plan(), registry(), 'US', 10000)).toBeNull()
    expect(await compileSchedule(plan(), registry(), 'US', 10000 + 32 * 86400000)).toBeNull()
  })
  it('resolves exact slot and repeat boundaries and provides next program', async () => {
    const s = await compile()
    const tune = (now: number) => tuneSchedule(s, registry(), 'US', now)
    expect(await tune(9999)).toBeNull()
    expect(await tune(10000)).toMatchObject({ assetId: 'a', offsetMs: 0, startsAtMs: 10000,
      endsAtMs: 11000, cycleIndex: 0, next: { assetId: 'b', startsAtMs: 11000 } })
    expect(await tune(11000)).toMatchObject({ assetId: 'b', offsetMs: 0, next: { assetId: 'a', startsAtMs: 13000 } })
    expect(await tune(13000)).toMatchObject({ assetId: 'a', offsetMs: 0, cycleIndex: 1 })
    expect(await tune(14500)).toEqual(await tuneSchedule(JSON.parse(JSON.stringify(s)), registry(), 'US', 14500))
    expect(await tune(19999)).toMatchObject({ assetId: 'a', remainingMs: 1, endsAtMs: 20000, next: null,
      playbackAuthorized: false, publicationAuthorized: false })
    expect(await tune(20000)).toBeNull()
    expect(await tune(NaN)).toBeNull()
  })
  it('clips partial slots and rejects tampering and mismatched territories', async () => {
    const s = (await compileSchedule(plan(), registry(), 'US', 11500))!
    expect(await tuneSchedule(s, registry(), 'US', 11499)).toMatchObject({ assetId: 'b', offsetMs: 499, remainingMs: 1, next: null })
    for (const patch of [{ registrySha256: '0'.repeat(64) }, { cycleMs: 1 },
      { playbackAuthorized: true }, { publicationAuthorized: true }, { mediaUrl: 'https://example.org' }]) {
      expect(await inspectSchedule({ ...s, ...patch }, registry(), 'US')).toBeNull()
    }
    expect(await tuneSchedule(s, registry(), 'GB', 11000)).toBeNull()
    expect(auditCheckedInPlayback().status).toBe('code-consistent')
  })
})
