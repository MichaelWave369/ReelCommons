import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import ReelArchiveGuide from './ReelArchiveGuide'
import { STATION_IDENTITIES, stationIdentity } from './reelStationIdentity'
import { REEL_STATIONS } from './reelStations'
describe('REEL station identities',()=>{
  it('maps twelve original identities exactly to the reserved station roster',()=>{
    expect(STATION_IDENTITIES.map(x=>x.channel)).toEqual(REEL_STATIONS.map(x=>x.channel))
    expect(new Set(STATION_IDENTITIES.map(x=>x.wordmark)).size).toBe(12)
    expect(STATION_IDENTITIES.every(x=>/^#[0-9a-f]{6}$/i.test(x.accent)&&Object.isFrozen(x))).toBe(true)
    expect(stationIdentity(50)).toBeNull()
    expect(stationIdentity('51')).toBeNull()
    expect(stationIdentity(54)?.wordmark).toBe('SILICON')
  })
  it('renders a silent station identity preview with texture opt-in',()=>{
    const html=renderToStaticMarkup(<ReelArchiveGuide/>)
    expect(html).toContain('STATION ID PREVIEW')
    expect(html).toContain('Yesterday, rediscovered.')
    expect(html).toContain('CRT texture: Off')
    expect(html).toContain('NOT ON AIR')
    expect(html).not.toMatch(/<video|<audio|<iframe|autoplay=/)
    expect(html).not.toContain('reel-station-crt')
  })
})
