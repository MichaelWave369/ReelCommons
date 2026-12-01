import {describe,it,expect} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import ReelCommunityDesk from './ReelCommunityDesk'
import ReelNetwork from './ReelNetwork'
import {COMMUNITY_SCHEMA,COMMUNITY_RELEASES,hashCommunityMedia,inspectCreatorReview,parseCreatorReview,REVIEW_MAX_BYTES} from './reelCommunity'
const media=()=>new Blob([new Uint8Array([0,0,0,16,102,116,121,112,0,0,0,0,0,0,0,0])])
async function review(){
 return {schema:COMMUNITY_SCHEMA,title:'Synthetic fixture',creatorCredit:'Fixture creator',rightsEvidence:'Synthetic rights claim',
 attribution:'Fixture credit',disclosure:'Synthetic media signature only',reviewer:'Fixture reviewer',sha256:await hashCommunityMedia(media()),
 sizeBytes:16,reviewedAtMs:1000,expiresAtMs:2000,territories:['US'],decision:'accepted',playbackAuthorized:false,publicationAuthorized:false}
}
describe('Independent programming intake',()=>{
 it('binds exact selected bytes without granting public release',async()=>{
   const r=await review()
   expect(r.sha256).toMatch(/^[a-f0-9]{64}$/)
   expect(await inspectCreatorReview(JSON.stringify(r),media(),'US',1000)).toMatchObject({status:'matched-review-claim',publicationAuthorized:false,playbackAuthorized:false})
   expect(await inspectCreatorReview(JSON.stringify(r),new Blob([new Uint8Array(16)]),'US',1000)).toMatchObject({status:'media-mismatch'})
 })
 it('denies expired, future, rejected, revoked, out-of-territory and malformed claims',async()=>{
   const r=await review()
   for(const [patch,country,now,status] of [[{},'US',2000,'expired'],[{},'US',999,'not-yet-valid'],[{decision:'revoked'},'US',1000,'revoked'],[{decision:'rejected'},'US',1000,'rejected'],[{},'GB',1000,'territory-blocked']] as const)
     expect(await inspectCreatorReview(JSON.stringify({...r,...patch}),media(),country,now)).toMatchObject({status})
   for(const patch of [{publicationAuthorized:true},{mediaUrl:'https://example.org'},{territories:['US','US']},{rightsEvidence:''},{expiresAtMs:1000}])
     expect(parseCreatorReview(JSON.stringify({...r,...patch}))).toBeNull()
   expect(parseCreatorReview('x'.repeat(REVIEW_MAX_BYTES+1))).toBeNull()
 })
 it('renders an honest empty catalog and no player or uploader',()=>{
   expect(COMMUNITY_RELEASES).toHaveLength(0)
   const html=renderToStaticMarkup(<ReelCommunityDesk/>)
   expect(html).toContain('0 published community releases')
   expect(html).not.toMatch(/<video|<audio|<iframe|autoplay=/)
   expect(renderToStaticMarkup(<ReelNetwork/>)).toContain('reel-community-title')
 })
})
