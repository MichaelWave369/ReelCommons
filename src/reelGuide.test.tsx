import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import ReelArchiveGuide from './ReelArchiveGuide'
import ReelNetwork from './ReelNetwork'
import { GUIDE_SCHEMA, GUIDE_MAX_BYTES, emptyGuideRows, guideRows, readGuideBundle, stepGuideChannel } from './reelGuide'
import { ARCHIVE_REGISTRY_SCHEMA } from './reelArchive'
import { STATION_CATALOG_SCHEMA } from './reelStations'
import { CHANNEL_LINEUP } from './channelSurf'
const bundle = () => ({
  schema: GUIDE_SCHEMA, country: 'US', epochMs: 10000, endsAtMs: 20000,
  registry: { schema: ARCHIVE_REGISTRY_SCHEMA, revision: 'r1', playbackAuthorized: false, publicationAuthorized: false,
    entries: ['a','b'].map(id=>({ assetId:id, identifier:'fixture_'+id, filename:'demo.mp4', title:'Fixture '+id,
      creator:'Fixture', attribution:'Fixture credit', licenseEvidence:'Synthetic only', reviewer:'Fixture reviewer',
      reviewedAtMs:10000, expiresAtMs:20000, territories:['US'], decision:'approved', mode:'scheduled-direct-stream' })) },
  catalog: { schema: STATION_CATALOG_SCHEMA, playbackAuthorized: false, publicationAuthorized: false,
    programs: ['a','b'].map(id=>({ channel:54, category:'computing', assetId:id, identifier:'fixture_'+id,
      filename:'demo.mp4', durationMs:1000, durationEvidence:'Synthetic only' })) },
})
describe('REEL Archive Guide',()=>{
  it('renders all reserved stations and no media by default, integrated into the Network',()=>{
    const html=renderToStaticMarkup(<ReelArchiveGuide/>)
    expect(html).toContain('NOT ON AIR')
    expect(html).toContain('CH 051')
    expect(html).toContain('CH 062')
    expect(html).toContain('Not programmed')
    expect(html).not.toMatch(/<video|<audio|<iframe|autoplay=/)
    expect(renderToStaticMarkup(<ReelNetwork/>)).toContain('id="reel-archive-guide"')
    expect(CHANNEL_LINEUP).toHaveLength(50)
    expect(emptyGuideRows()).toHaveLength(12)
  })
  it('wraps channel controls and handles filtered stations',()=>{
    expect(stepGuideChannel([51,54,62],62,1)).toBe(51)
    expect(stepGuideChannel([51,54,62],51,-1)).toBe(62)
    expect(stepGuideChannel([54],51,1)).toBe(54)
    expect(stepGuideChannel([],51,1)).toBeNull()
  })
  it('derives now/next and honest outside-window state from local plans',async()=>{
    const session=(await readGuideBundle(JSON.stringify(bundle())))!
    const row=(await guideRows(session,11000)).find(r=>r.channel===54)
    expect(row).toMatchObject({status:'planned',current:'Fixture b',next:'Fixture a',offsetMs:0})
    expect((await guideRows(session,20000)).find(r=>r.channel===54)).toMatchObject({status:'outside-window',current:null,next:null})
  })
  it('rejects oversized, malformed and authority-injected bundles',async()=>{
    for(const text of ['{', 'null', 'x'.repeat(GUIDE_MAX_BYTES+1),
      JSON.stringify({...bundle(), schema:'v2'}), JSON.stringify({...bundle(), playbackAuthorized:true}),
      JSON.stringify({...bundle(), catalog:{...bundle().catalog, publicationAuthorized:true}})])
      expect(await readGuideBundle(text)).toBeNull()
    const b=bundle(); b.registry.entries[0].decision='revoked'
    const session=(await readGuideBundle(JSON.stringify(b)))!
    expect((await guideRows(session,11000)).find(r=>r.channel===54)).toMatchObject({status:'blocked',current:null})
  })
})
