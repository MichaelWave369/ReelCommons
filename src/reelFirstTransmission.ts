import { hashCommunityMedia, COMMUNITY_MAX_BYTES } from './reelCommunity'

// Publisher-listed file; not a verified local download or a release.
export const COSMOS_CANDIDATE = Object.freeze({
  id: 'nasa-svs-5415-fancy-360p', channel: 57, title: 'Moon Phase and Libration, 2025',
  sourcePage: 'https://svs.gsfc.nasa.gov/5415/',
  sourceFile: 'https://svs.gsfc.nasa.gov/vis/a000000/a005400/a005415/phases_2025_fancy_360p30.mp4',
  filename: 'phases_2025_fancy_360p30.mp4',
  credit: "NASA's Scientific Visualization Studio",
  rightsPolicy: 'https://svs.gsfc.nasa.gov/help/',
  usageGuidelines: 'https://www.nasa.gov/nasa-brand-center/images-and-media/',
  reviewNote: 'The publisher lists a separate music-bearing edition; exclude it. Verify the selected file and all tracks before any release.',
  sourceVerified: false, playbackAuthorized: false, publicationAuthorized: false,
})
export const CANDIDATE_RECEIPT_SCHEMA = 'REEL_CANDIDATE_TECHNICAL_RECEIPT_V1' as const
type Observation = { durationSeconds: number; width: number; height: number }
export function candidateReceipt(digest: unknown, size: number, observation: Observation) {
  if(typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest) ||
    !Number.isSafeInteger(size) || size<16 || size>COMMUNITY_MAX_BYTES ||
    !Number.isFinite(observation.durationSeconds) || observation.durationSeconds<=0 ||
    observation.durationSeconds>86400 || observation.width!==640 || observation.height!==360) return null
  return {schema:CANDIDATE_RECEIPT_SCHEMA,candidateId:COSMOS_CANDIDATE.id,sha256:digest,sizeBytes:size,
    durationMs:Math.round(observation.durationSeconds*1000),width:observation.width,height:observation.height,
    sourceVerified:false,audioTracksVerified:false,decodedPlaybackVerified:false,
    playbackAuthorized:false,publicationAuthorized:false}
}
// Detached, user-selected local media only. No remote fetch, play or autoplay.
export function observeLocalMetadata(media: Blob, signal: AbortSignal): Promise<Observation | null> {
  if(signal.aborted || media.size<16 || media.size>COMMUNITY_MAX_BYTES)return Promise.resolve(null)
  return new Promise(resolve=>{
    const video=document.createElement('video')
    const url=URL.createObjectURL(media)
    let done=false
    let timer: ReturnType<typeof setTimeout>
    const finish=(value:Observation|null)=>{
      if(done)return
      done=true;clearTimeout(timer);signal.removeEventListener('abort',abort)
      video.onloadedmetadata=null;video.onerror=null
      video.removeAttribute('src');video.load();URL.revokeObjectURL(url)
      resolve(value)
    }
    const abort=()=>finish(null)
    timer=setTimeout(abort,15000)
    signal.addEventListener('abort',abort,{once:true})
    video.preload='metadata'
    video.onloadedmetadata=()=>finish({durationSeconds:video.duration,width:video.videoWidth,height:video.videoHeight})
    video.onerror=abort
    try{video.src=url}catch{finish(null)}
  })
}
export async function inspectCandidate(media: Blob, signal: AbortSignal) {
  if(signal.aborted)return null
  const hash=await hashCommunityMedia(media)
  if(!hash||signal.aborted)return null
  const observation=await observeLocalMetadata(media,signal)
  return observation&&!signal.aborted?candidateReceipt(hash,media.size,observation):null
}
