// Independent programming intake. Local byte matching is not rights authentication.
export const COMMUNITY_SCHEMA = 'REEL_CREATOR_REVIEW_V1' as const
export const COMMUNITY_MAX_BYTES = 64 * 1024 * 1024
export const REVIEW_MAX_BYTES = 16 * 1024
const sha = /^[a-f0-9]{64}$/
const timestamp = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 4102444800000
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const exact = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k))
const bounded = (v: unknown, n: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= n && !/[\u0000-\u001f\u007f]/.test(v)
export type CreatorReview = {
  schema: typeof COMMUNITY_SCHEMA; title: string; creatorCredit: string; rightsEvidence: string;
  attribution: string; disclosure: string; reviewer: string; sha256: string; sizeBytes: number;
  reviewedAtMs: number; expiresAtMs: number; territories: string[];
  decision: 'accepted' | 'rejected' | 'revoked'; playbackAuthorized: false; publicationAuthorized: false;
}
export function parseCreatorReview(text: string): CreatorReview | null {
  if (text.length > REVIEW_MAX_BYTES || new TextEncoder().encode(text).byteLength > REVIEW_MAX_BYTES) return null
  try {
    const v: unknown = JSON.parse(text)
    if (!object(v) || !exact(v,['schema','title','creatorCredit','rightsEvidence','attribution','disclosure','reviewer','sha256','sizeBytes','reviewedAtMs','expiresAtMs','territories','decision','playbackAuthorized','publicationAuthorized']) ||
      v.schema !== COMMUNITY_SCHEMA || !bounded(v.title,240) || !bounded(v.creatorCredit,240) ||
      !bounded(v.rightsEvidence,2000) || !bounded(v.attribution,500) || !bounded(v.disclosure,500) || !bounded(v.reviewer,120) ||
      typeof v.sha256 !== 'string' || !sha.test(v.sha256) || typeof v.sizeBytes !== 'number' || !Number.isSafeInteger(v.sizeBytes) ||
      v.sizeBytes < 16 || v.sizeBytes > COMMUNITY_MAX_BYTES || !timestamp(v.reviewedAtMs) || !timestamp(v.expiresAtMs) ||
      v.expiresAtMs <= v.reviewedAtMs || !Array.isArray(v.territories) || v.territories.length < 1 || v.territories.length > 250 ||
      !v.territories.every(t=>typeof t==='string'&&/^[A-Z]{2}$/.test(t)) || new Set(v.territories).size!==v.territories.length ||
      (v.decision !== 'accepted' && v.decision !== 'rejected' && v.decision !== 'revoked') ||
      v.playbackAuthorized !== false || v.publicationAuthorized !== false) return null
    return {schema:COMMUNITY_SCHEMA,title:v.title,creatorCredit:v.creatorCredit,rightsEvidence:v.rightsEvidence,
      attribution:v.attribution,disclosure:v.disclosure,reviewer:v.reviewer,sha256:v.sha256,sizeBytes:v.sizeBytes,
      reviewedAtMs:v.reviewedAtMs,expiresAtMs:v.expiresAtMs,territories:[...v.territories],decision:v.decision,
      playbackAuthorized:false,publicationAuthorized:false}
  } catch { return null }
}
export async function hashCommunityMedia(media: Blob): Promise<string | null> {
  if(media.size<16||media.size>COMMUNITY_MAX_BYTES)return null
  try {
    const prefix=new Uint8Array(await media.slice(0,16).arrayBuffer())
    if(String.fromCharCode(...prefix.slice(4,8))!=='ftyp')return null
    const bytes=await globalThis.crypto.subtle.digest('SHA-256',await media.arrayBuffer())
    return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('')
  } catch { return null }
}
export async function inspectCreatorReview(text: string, media: Blob, country: unknown, nowMs: unknown) {
  const record=parseCreatorReview(text)
  if(!record||!timestamp(nowMs)||typeof country!=='string'||!/^[A-Z]{2}$/.test(country))return null
  const status = record.decision==='revoked'?'revoked':record.decision==='rejected'?'rejected':
    nowMs<record.reviewedAtMs?'not-yet-valid':nowMs>=record.expiresAtMs?'expired':
    !record.territories.includes(country)?'territory-blocked':
    media.size!==record.sizeBytes||await hashCommunityMedia(media)!==record.sha256?'media-mismatch':'matched-review-claim'
  return {status,record,playbackAuthorized:false as const,publicationAuthorized:false as const}
}
// Checked-in public catalog is empty until a separately trusted publisher release.
export const COMMUNITY_RELEASES = Object.freeze([])
