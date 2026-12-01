import { parseArchiveRegistry } from './reelArchive'
import type { ArchiveRegistry } from './reelArchive'
import { REEL_STATIONS, compileStationLineup } from './reelStations'
import type { StationProgramming } from './reelStations'
import { tuneSchedule } from './reelSchedule'

export const GUIDE_SCHEMA = 'REEL_ARCHIVE_GUIDE_V1' as const
export const GUIDE_MAX_BYTES = 1024 * 1024
export type GuideRow = {
  channel: number; name: string; description: string; category: string
  status: 'empty' | 'blocked' | 'outside-window' | 'planned'
  current: string | null; next: string | null
  startsAtMs: number | null; endsAtMs: number | null; offsetMs: number | null
}
export type GuideSession = { registry: ArchiveRegistry; lineup: StationProgramming[]; country: string }
export const emptyGuideRows = (): GuideRow[] => REEL_STATIONS.map(s => ({
  channel: s.channel, name: s.name, description: s.description, category: s.category,
  status: 'empty', current: null, next: null, startsAtMs: null, endsAtMs: null, offsetMs: null,
}))
export function stepGuideChannel(channels: readonly number[], selected: number, direction: -1 | 1): number | null {
  if (!channels.length) return null
  const index = channels.indexOf(selected)
  return index < 0 ? channels[direction === 1 ? 0 : channels.length - 1] :
    channels[(index + direction + channels.length) % channels.length]
}
export async function readGuideBundle(text: string): Promise<GuideSession | null> {
  if (text.length > GUIDE_MAX_BYTES || new TextEncoder().encode(text).byteLength > GUIDE_MAX_BYTES) return null
  try {
    const v = JSON.parse(text)
    const keys = ['schema', 'registry', 'catalog', 'country', 'epochMs', 'endsAtMs']
    if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== keys.length ||
        !keys.every(k => Object.hasOwn(v, k)) || v.schema !== GUIDE_SCHEMA ||
        typeof v.country !== 'string') return null
    const registry = parseArchiveRegistry(v.registry)
    if (!registry) return null
    const lineup = await compileStationLineup(v.catalog, registry, v.country, v.epochMs, v.endsAtMs)
    return lineup ? { registry, lineup, country: v.country } : null
  } catch { return null }
}
export async function guideRows(session: GuideSession, nowMs: number): Promise<GuideRow[]> {
  const titles = new Map(session.registry.entries.map(e => [e.assetId, e.title]))
  return Promise.all(session.lineup.map(async s => {
    const row: GuideRow = { channel: s.channel, name: s.name, description: s.description,
      category: s.category, status: s.status, current: null, next: null,
      startsAtMs: null, endsAtMs: null, offsetMs: null }
    if (s.status !== 'planned' || !s.schedule) return row
    const slot = await tuneSchedule(s.schedule, session.registry, session.country, nowMs)
    if (!slot) return { ...row, status: 'outside-window' as const }
    return { ...row, current: titles.get(slot.assetId) ?? null,
      next: slot.next ? titles.get(slot.next.assetId) ?? null : null,
      startsAtMs: slot.startsAtMs, endsAtMs: slot.endsAtMs, offsetMs: slot.offsetMs }
  }))
}
