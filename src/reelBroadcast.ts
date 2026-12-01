// REEL Rewind phase 01: planning only. No playback or publishing authority.
export const BROADCAST_SCHEMA = 'REEL_BROADCAST_PLAN_V1' as const
export const ARCHIVE_CHANNELS = Object.freeze([
  'Retro', 'Saturday', 'Midnight', 'Silicon', 'Arcade', 'Underground',
  'Cosmos', 'Time Machine', 'Groove', 'Mystery', 'Cinema Classics', 'Random',
].map((name, index) => Object.freeze({ channel: 51 + index, name: 'REEL ' + name })))

export type BroadcastSlot = { assetId: string; durationMs: number }
export type BroadcastPlan = {
  schema: typeof BROADCAST_SCHEMA
  channel: number
  epochMs: number
  slots: BroadcastSlot[]
  playbackAuthorized: false
  publicationAuthorized: false
}
const MAX_SLOT_MS = 24 * 60 * 60 * 1000
const MAX_SLOTS = 512
const validEpoch = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 4102444800000
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))

// Imported plans are untrusted, even if valid. IDs are opaque planning references,
// never URLs. A separate reviewed registry must resolve rights and playback later.
export function parseBroadcastPlan(value: unknown): BroadcastPlan | null {
  if (!record(value) || !exact(value, ['schema', 'channel', 'epochMs', 'slots',
    'playbackAuthorized', 'publicationAuthorized'])) return null
  if (value.schema !== BROADCAST_SCHEMA || value.playbackAuthorized !== false ||
      value.publicationAuthorized !== false ||
      typeof value.channel !== 'number' ||
      !ARCHIVE_CHANNELS.some(c => c.channel === value.channel) ||
      !validEpoch(value.epochMs) || !Array.isArray(value.slots) ||
      value.slots.length < 1 || value.slots.length > MAX_SLOTS) return null
  const slots: BroadcastSlot[] = []
  for (const slot of value.slots) {
    if (!record(slot) || !exact(slot, ['assetId', 'durationMs']) ||
        typeof slot.assetId !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,95}$/.test(slot.assetId) ||
        typeof slot.durationMs !== 'number' || !Number.isSafeInteger(slot.durationMs) ||
        slot.durationMs <= 0 || slot.durationMs > MAX_SLOT_MS) return null
    slots.push({ assetId: slot.assetId, durationMs: slot.durationMs })
  }
  return { schema: BROADCAST_SCHEMA, channel: value.channel, epochMs: value.epochMs,
    slots, playbackAuthorized: false, publicationAuthorized: false }
}

export function resolveBroadcastSlot(value: unknown, nowMs: number) {
  const plan = parseBroadcastPlan(value)
  if (!plan || !validEpoch(nowMs) || nowMs < plan.epochMs) return null
  const cycleMs = plan.slots.reduce((sum, slot) => sum + slot.durationMs, 0)
  let offsetMs = (nowMs - plan.epochMs) % cycleMs
  for (const [index, slot] of plan.slots.entries()) {
    if (offsetMs < slot.durationMs) {
      return { channel: plan.channel, index, assetId: slot.assetId, offsetMs,
        remainingMs: slot.durationMs - offsetMs,
        playbackAuthorized: false as const, publicationAuthorized: false as const }
    }
    offsetMs -= slot.durationMs
  }
  return null
}
