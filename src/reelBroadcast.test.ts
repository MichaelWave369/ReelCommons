import { describe, expect, it } from 'vitest'
import { ARCHIVE_CHANNELS, BROADCAST_SCHEMA, parseBroadcastPlan, resolveBroadcastSlot } from './reelBroadcast'
import { auditCheckedInPlayback } from './playbackTrustGate'
const plan = () => ({
  schema: BROADCAST_SCHEMA, channel: 51, epochMs: 10000,
  slots: [{ assetId: 'fixture_a', durationMs: 1000 }, { assetId: 'fixture_b', durationMs: 2000 }],
  playbackAuthorized: false, publicationAuthorized: false,
})
describe('REEL Rewind planning contract', () => {
  it('reserves twelve distinct candidate channels after 050', () => {
    expect(ARCHIVE_CHANNELS.map(c => c.channel)).toEqual(Array.from({ length: 12 }, (_, i) => 51 + i))
    expect(auditCheckedInPlayback().status).toBe('code-consistent')
  })
  it('resolves UTC offsets deterministically including exact boundaries and repeat', () => {
    expect(resolveBroadcastSlot(plan(), 9999)).toBeNull()
    expect(resolveBroadcastSlot(plan(), 10000)).toMatchObject({ index: 0, offsetMs: 0, remainingMs: 1000 })
    expect(resolveBroadcastSlot(plan(), 10999)).toMatchObject({ index: 0, offsetMs: 999, remainingMs: 1 })
    expect(resolveBroadcastSlot(plan(), 11000)).toMatchObject({ index: 1, offsetMs: 0, remainingMs: 2000 })
    expect(resolveBroadcastSlot(plan(), 12999)).toMatchObject({ index: 1, offsetMs: 1999 })
    expect(resolveBroadcastSlot(plan(), 13000)).toEqual(resolveBroadcastSlot(plan(), 10000))
    expect(resolveBroadcastSlot(plan(), 10000 + 3000 * 100000 + 1001)).toMatchObject({ index: 1, offsetMs: 1 })
  })
  it('fails closed for malformed inputs, injected routes and authority claims', () => {
    for (const v of [null, {}, { ...plan(), schema: 'v2' }, { ...plan(), channel: 50 },
      { ...plan(), channel: 63 }, { ...plan(), epochMs: NaN },
      { ...plan(), playbackAuthorized: true }, { ...plan(), publicationAuthorized: true },
      { ...plan(), mediaUrl: 'https://example.org/video' },
      { ...plan(), slots: [] }, { ...plan(), slots: Array(513).fill(plan().slots[0]) },
      ...[0, -1, Infinity, 1.5, 86400001].map(durationMs => ({ ...plan(), slots: [{ assetId: 'a', durationMs }] })),
      { ...plan(), slots: [{ assetId: 'https://example.org', durationMs: 1 }] },
      { ...plan(), slots: [{ assetId: 'a', durationMs: 1, url: 'https://example.org' }] },
    ]) expect(parseBroadcastPlan(v)).toBeNull()
    expect(resolveBroadcastSlot(plan(), Infinity)).toBeNull()
    expect(resolveBroadcastSlot(plan(), 10000.5)).toBeNull()
  })
  it('copies input and never returns playback or publication permission', () => {
    const source = plan()
    const parsed = parseBroadcastPlan(source)!
    source.slots[0].assetId = 'changed'
    expect(parsed.slots[0].assetId).toBe('fixture_a')
    expect(resolveBroadcastSlot(parsed, 10000)).toMatchObject({ playbackAuthorized: false, publicationAuthorized: false })
  })
})
