// Phase 03: finite review-bound continuous schedule, never a playback grant.
import { parseBroadcastPlan, resolveBroadcastSlot } from './reelBroadcast'
import type { BroadcastPlan } from './reelBroadcast'
import { parseArchiveRegistry } from './reelArchive'
import type { ArchiveRegistry } from './reelArchive'

export const SCHEDULE_SCHEMA = 'REEL_COMPILED_SCHEDULE_V1' as const
const MAX_TIME = 4102444800000
const MAX_WINDOW_MS = 31 * 86400000
const time = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= MAX_TIME
const countryCode = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Z]{2}$/.test(v)
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))
const compareId = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
// Only normalized records reach this digest. Sort sets explicitly, never by locale.
async function registryDigest(registry: ArchiveRegistry): Promise<string | null> {
  try {
    const canonical = JSON.stringify({ ...registry, entries: [...registry.entries]
      .sort((a, b) => compareId(a.assetId, b.assetId))
      .map(e => ({ ...e, territories: [...e.territories].sort(compareId) })) })
    const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
  } catch { return null }
}
export type CompiledSchedule = {
  schema: typeof SCHEDULE_SCHEMA
  plan: BroadcastPlan
  registryRevision: string
  registrySha256: string
  country: string
  endsAtMs: number
  cycleMs: number
  playbackAuthorized: false
  publicationAuthorized: false
}
// All referenced records must cover the entire requested window. A finite
// window prevents yesterday's approvals from becoming perpetual permission.
export async function compileSchedule(planInput: unknown, registryInput: unknown,
  country: unknown, endsAtMs: unknown): Promise<CompiledSchedule | null> {
  const plan = parseBroadcastPlan(planInput)
  const registry = parseArchiveRegistry(registryInput)
  if (!plan || !registry || !countryCode(country) || !time(endsAtMs) ||
      endsAtMs <= plan.epochMs || endsAtMs - plan.epochMs > MAX_WINDOW_MS) return null
  const byId = new Map(registry.entries.map(e => [e.assetId, e]))
  for (const slot of plan.slots) {
    const entry = byId.get(slot.assetId)
    if (!entry || entry.decision !== 'approved' || !entry.territories.includes(country) ||
        entry.reviewedAtMs > plan.epochMs || entry.expiresAtMs < endsAtMs) return null
  }
  const digest = await registryDigest(registry)
  if (!digest) return null
  return { schema: SCHEDULE_SCHEMA, plan, registryRevision: registry.revision,
    registrySha256: digest, country, endsAtMs,
    cycleMs: plan.slots.reduce((sum, slot) => sum + slot.durationMs, 0),
    playbackAuthorized: false, publicationAuthorized: false }
}
const keys = ['schema', 'plan', 'registryRevision', 'registrySha256', 'country',
  'endsAtMs', 'cycleMs', 'playbackAuthorized', 'publicationAuthorized']
// A serialized compiled package is untrusted. Recompile against the caller's
// current registry and explicit territory; reject stale or modified pins.
export async function inspectSchedule(input: unknown, registry: unknown, country: unknown) {
  if (!object(input) || !exact(input, keys) || input.schema !== SCHEDULE_SCHEMA ||
      input.playbackAuthorized !== false || input.publicationAuthorized !== false ||
      input.country !== country) return null
  const expected = await compileSchedule(input.plan, registry, country, input.endsAtMs)
  if (!expected || input.registryRevision !== expected.registryRevision ||
      input.registrySha256 !== expected.registrySha256 || input.cycleMs !== expected.cycleMs) return null
  return expected
}
// Shared UTC timeline. End-exclusive schedule window and slot boundaries.
// No automatic fetching, seeking, clock synchronization or route resolution.
export async function tuneSchedule(input: unknown, registry: unknown, country: unknown, nowMs: unknown) {
  if (!time(nowMs)) return null
  const schedule = await inspectSchedule(input, registry, country)
  if (!schedule || nowMs < schedule.plan.epochMs || nowMs >= schedule.endsAtMs) return null
  const slot = resolveBroadcastSlot(schedule.plan, nowMs)
  if (!slot) return null
  const startsAtMs = nowMs - slot.offsetMs
  const naturalEnd = nowMs + slot.remainingMs
  const endsAtMs = Math.min(naturalEnd, schedule.endsAtMs)
  const next = endsAtMs < schedule.endsAtMs ? resolveBroadcastSlot(schedule.plan, endsAtMs) : null
  return { ...slot, remainingMs: endsAtMs - nowMs, startsAtMs, endsAtMs,
    cycleIndex: Math.floor((nowMs - schedule.plan.epochMs) / schedule.cycleMs),
    next: next ? { assetId: next.assetId, index: next.index, startsAtMs: endsAtMs } : null }
}
