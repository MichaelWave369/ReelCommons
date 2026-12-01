import { useRef,useState,useEffect } from 'react'
import { COMMUNITY_MAX_BYTES,REVIEW_MAX_BYTES,COMMUNITY_SCHEMA,COMMUNITY_RELEASES,hashCommunityMedia,inspectCreatorReview } from './reelCommunity'
export default function ReelCommunityDesk() {
  const [media,setMedia]=useState<File|null>(null)
  const [review,setReview]=useState('')
  const [country,setCountry]=useState('')
  const [output,setOutput]=useState('')
  const [busy,setBusy]=useState(false)
  const token=useRef(0)
  useEffect(()=>()=>{token.current++},[])
  function reset(){token.current++;setOutput('');setBusy(false)}
  async function run(mode:'hash'|'inspect'){
    if(!media)return
    reset();const id=token.current;setBusy(true)
    try{
      if(mode==='hash'){
        const digest=await hashCommunityMedia(media)
        if(id===token.current)setOutput(digest?'Local SHA-256: '+digest+' · '+media.size+' bytes. File signature checked; decoding and rights not verified.':'Invalid MP4 signature, size or unavailable SHA-256.')
      }else{
        const result=await inspectCreatorReview(review,media,country,Date.now())
        if(id===token.current)setOutput(result?result.status+' · '+result.record.title+' · '+result.record.creatorCredit+' · Attribution: '+result.record.attribution+' · Disclosure: '+result.record.disclosure+' · No public release authority.':'Invalid review record or territory.')
      }
    }catch{if(id===token.current)setOutput('Local inspection failed.')}
    finally{if(id===token.current)setBusy(false)}
  }
  return <section className="reel-archive-guide" aria-labelledby="reel-community-title">
    <header><span>REEL TOGETHER / INDEPENDENT PROGRAMMING</span><h3 id="reel-community-title">Creator contribution desk</h3>
      <p>{COMMUNITY_RELEASES.length} published community releases verified here. Local preparation only; no submission, account or upload.</p></header>
    <p>Keep your ownership and credits. Select your finished MP4 (maximum 64 MiB) and inspect its hash or compare it to a separately prepared, unsigned review record.</p>
    <div className="reel-guide-import">
      <label>Local MP4<input type="file" accept=".mp4,video/mp4" onChange={e=>{reset();setMedia(e.target.files?.[0]??null)}}/></label>
      <button type="button" disabled={busy||!media||media.size>COMMUNITY_MAX_BYTES} onClick={()=>void run('hash')}>Calculate local SHA-256</button>
    </div>
    <label>Review JSON ({COMMUNITY_SCHEMA})<textarea style={{display:'block',width:'100%',maxWidth:'100%',minHeight:100}} maxLength={REVIEW_MAX_BYTES} value={review} onChange={e=>{reset();setReview(e.target.value)}} /></label>
    <div className="reel-guide-controls">
      <label>Planning territory (two-letter country code)<input size={4} maxLength={2} value={country} onChange={e=>{reset();setCountry(e.target.value.toUpperCase())}}/></label>
      <button type="button" disabled={busy||!media||media.size>COMMUNITY_MAX_BYTES||!review||!/^[A-Z]{2}$/.test(country)} onClick={()=>void run('inspect')}>Inspect review and exact media</button>
      <button type="button" onClick={()=>{reset();setReview('');setCountry('')}}>Clear review</button>
    </div>
    <p role="status" style={{overflowWrap:'anywhere'}}>{busy?'Inspecting locally…':output}</p>
    <p>Review evidence is an unauthenticated claim. A matching hash does not grant permission, establish creator identity, confirm licensing, or schedule a program. No media player or publishing route is connected.</p>
  </section>
}
