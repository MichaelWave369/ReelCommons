import {describe,it,expect} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import ReelFirstTransmission from './ReelFirstTransmission'
import ReelNetwork from './ReelNetwork'
import {COSMOS_CANDIDATE,candidateReceipt,inspectCandidate} from './reelFirstTransmission'
import {auditCheckedInPlayback} from './playbackTrustGate'
describe('First Transmission candidate',()=>{
  it('pins one official publisher listing, not a route or approval',()=>{
    expect(COSMOS_CANDIDATE).toMatchObject({channel:57,sourceVerified:false,playbackAuthorized:false,publicationAuthorized:false})
    expect(new URL(COSMOS_CANDIDATE.sourceFile).hostname).toBe('svs.gsfc.nasa.gov')
    expect(COSMOS_CANDIDATE.sourceFile.endsWith('/'+COSMOS_CANDIDATE.filename)).toBe(true)
    expect(auditCheckedInPlayback().status).toBe('code-consistent')
  })
  it('records only observed bounded metadata and exact local hash',()=>{
    const hash='a'.repeat(64)
    const r=candidateReceipt(hash,100,{durationSeconds:12.5,width:640,height:360})
    expect(r).toMatchObject({durationMs:12500,sha256:hash,sourceVerified:false,audioTracksVerified:false,decodedPlaybackVerified:false,publicationAuthorized:false})
    for(const durationSeconds of [0,Infinity,NaN,86401])
      expect(candidateReceipt(hash,100,{durationSeconds,width:640,height:360})).toBeNull()
    expect(candidateReceipt(hash,100,{durationSeconds:12,width:1280,height:720})).toBeNull()
    expect(candidateReceipt('wrong',100,{durationSeconds:12,width:640,height:360})).toBeNull()
  })
  it('aborted inspection returns no receipt before touching browser media APIs',async()=>{
    const c=new AbortController();c.abort()
    expect(await inspectCandidate(new Blob(),c.signal)).toBeNull()
  })
  it('renders a deliberate source link and no media element by default',()=>{
    const html=renderToStaticMarkup(<ReelFirstTransmission/>)
    expect(html).toContain('Moon Phase and Libration, 2025')
    expect(html).toContain('not on air')
    expect(html).not.toMatch(/<video|<audio|<iframe|autoplay=/)
    expect(renderToStaticMarkup(<ReelNetwork/>)).toContain('reel-first-transmission-title')
  })
})
