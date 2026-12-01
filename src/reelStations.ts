// Phase 04: editorial station catalog and source-bound programming intake.
import { ARCHIVE_CHANNELS, BROADCAST_SCHEMA } from './reelBroadcast'
import { parseArchiveRegistry } from './reelArchive'
import { compileSchedule } from './reelSchedule'
import type { CompiledSchedule } from './reelSchedule'

const editorial = [
  ['retro', 'Vintage television and cultural time capsules'],
  ['animation', 'Classic animation and Saturday morning programming'],
  ['midnight', 'Classic horror, strange cinema and B-movies'],
  ['computing', 'Vintage computers and technology history'],
  ['gaming', 'Retro gaming and game history'],
  ['experimental', 'Public access and experimental filmmaking'],
  ['space', 'Astronomy and scientific exploration'],
  ['history', 'Historical footage and documentaries'],
  ['music', 'Rights-reviewed music and performances'],
  ['mystery', 'Folklore and clearly labeled speculative history'],
  ['cinema', 'Classic feature films and silent cinema'],
  ['eclectic', 'Editorially selected discoveries across genres'],
] as const
export const REEL_STATIONS = Object.freeze(ARCHIVE_CHANNELS.map((station, index) =>
  Object.freeze({ ...station, category: editorial[index][0], description: editorial[index][1],
    onAir: false as const })))
export const STATION_CATALOG_SCHEMA = 'REEL_STATION_CATALOG_V1' as const
type Category = typeof editorial[number][0]
export type StationProgram = {
  channel: number; category: Category; assetId: string; identifier: string; filename: string
  durationMs: number; durationEvidence: string
}
export type StationCatalog = {
  schema: typeof STATION_CATALOG_SCHEMA; programs: StationProgram[]
  playbackAuthorized: false; publicationAuthorized: false
}
// No approved media is shipped by implication. The empty catalog is intentional.
export const EMPTY_STATION_CATALOG = Object.freeze({
  schema: STATION_CATALOG_SCHEMA, programs: Object.freeze([]),
  playbackAuthorized: false as const, publicationAuthorized: false as const,
})
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))
const evidence = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 1000 &&
  !/[\u0000-\u001f\u007f]/.test(v)

export function parseStationCatalog(input: unknown, registryInput: unknown): StationCatalog | null {
  const registry = parseArchiveRegistry(registryInput)
  if (!registry || !object(input) || !exact(input, ['schema', 'programs', 'playbackAuthorized', 'publicationAuthorized']) ||
      input.schema !== STATION_CATALOG_SCHEMA || input.playbackAuthorized !== false ||
      input.publicationAuthorized !== false || !Array.isArray(input.programs) ||
      input.programs.length > 512) return null
  const reviews = new Map(registry.entries.map(e => [e.assetId, e]))
  const programs: StationProgram[] = []
  const assigned = new Set<string>()
  const durations = new Map<string, number>()
  for (const p of input.programs) {
    if (!object(p) || !exact(p, ['channel', 'category', 'assetId', 'identifier', 'filename', 'durationMs', 'durationEvidence']) ||
        typeof p.assetId !== 'string' || typeof p.durationMs !== 'number' ||
        !Number.isSafeInteger(p.durationMs) || p.durationMs <= 0 || p.durationMs > 86400000 ||
        !evidence(p.durationEvidence)) return null
    const station = REEL_STATIONS.find(s => s.channel === p.channel && s.category === p.category)
    const review = reviews.get(p.assetId)
    if (!station || !review || review.identifier !== p.identifier || review.filename !== p.filename) return null
    const key = station.channel + ':' + review.assetId
    if (assigned.has(key) || (durations.has(review.assetId) && durations.get(review.assetId) !== p.durationMs)) return null
    assigned.add(key); durations.set(review.assetId, p.durationMs)
    programs.push({ channel: station.channel, category: station.category, assetId: review.assetId,
      identifier: review.identifier, filename: review.filename, durationMs: p.durationMs,
      durationEvidence: p.durationEvidence })
  }
  return { schema: STATION_CATALOG_SCHEMA, programs, playbackAuthorized: false, publicationAuthorized: false }
}

export type StationProgramming = {
  channel: number; name: string; category: Category; description: string
  onAir: false; status: 'empty' | 'blocked' | 'planned'; programCount: number
  schedule: CompiledSchedule | null
}
// Editorial array order is deliberate. A bad review blocks the whole station
// rather than silently substituting unrelated programming.
export async function compileStationLineup(input: unknown, registryInput: unknown,
  country: unknown, epochMs: number, endsAtMs: number): Promise<StationProgramming[] | null> {
  const registry = parseArchiveRegistry(registryInput)
  const catalog = parseStationCatalog(input, registry)
  if (!registry || !catalog || typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) ||
      !Number.isSafeInteger(epochMs) || !Number.isSafeInteger(endsAtMs) ||
      epochMs < 0 || endsAtMs > 4102444800000 || endsAtMs <= epochMs ||
      endsAtMs - epochMs > 31 * 86400000) return null
  return Promise.all(REEL_STATIONS.map(async (station): Promise<StationProgramming> => {
    const programs = catalog.programs.filter(p => p.channel === station.channel)
    const schedule = programs.length ? await compileSchedule({
      schema: BROADCAST_SCHEMA, channel: station.channel, epochMs,
      slots: programs.map(({ assetId, durationMs }) => ({ assetId, durationMs })),
      playbackAuthorized: false, publicationAuthorized: false,
    }, registry, country, endsAtMs) : null
    return { ...station, status: !programs.length ? 'empty' : schedule ? 'planned' : 'blocked',
      programCount: programs.length, schedule }
  }))
}
