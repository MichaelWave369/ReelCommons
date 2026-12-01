import {useEffect,useRef,useState} from 'react'
import {COSMOS_CANDIDATE,inspectCandidate} from './reelFirstTransmission'
import {COMMUNITY_MAX_BYTES} from './reelCommunity'
export default function ReelFirstTransmission(){
  const [media,setMedia]=useState<File|null>(null)
  const [receipt,setReceipt]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const active=useRef<AbortController|null>(null)
  useEffect(()=>()=>{active.current?.abort();active.current=null},[])
  function clear(){
    active.current?.abort();active.current=null
    setReceipt('');setNotice('');setBusy(false)
  }
  async function inspect(){
    if(!media)return
    clear()
    const controller=new AbortController();active.current=controller;setBusy(true)
    try{
      const result=await inspectCandidate(media,controller.signal)
      if(active.current!==controller)return
      if(result){setReceipt(JSON.stringify(result,null,2));setNotice('Local technical receipt created. Source identity, audio tracks and rights still unverified.')}
      else setNotice('Inspection failed: check MP4 signature, size, dimensions and browser metadata support.')
    }catch{if(active.current===controller)setNotice('Local metadata inspection failed.')}
    finally{if(active.current===controller){setBusy(false);active.current=null}}
  }
  return <section className="reel-archive-guide" aria-labelledby="reel-first-transmission-title">
    <header><span>FIRST TRANSMISSION / CH 057 · REEL COSMOS</span>
      <h3 id="reel-first-transmission-title">First real programming candidate</h3></header>
    <strong>{COSMOS_CANDIDATE.title}</strong>
    <p>Credit: {COSMOS_CANDIDATE.credit}. Publisher-listed 640 × 360 MP4; proposed educational programming, not on air.</p>
    <p>{COSMOS_CANDIDATE.reviewNote}</p>
    <div className="reel-guide-controls">
      <a href={COSMOS_CANDIDATE.sourcePage} target="_blank" rel="noopener noreferrer">View original NASA publication ↗</a>
      <a href={COSMOS_CANDIDATE.sourceFile} target="_blank" rel="noopener noreferrer">Open publisher MP4 ↗</a>
      <a href={COSMOS_CANDIDATE.rightsPolicy} target="_blank" rel="noopener noreferrer">SVS reuse policy ↗</a>
      <a href={COSMOS_CANDIDATE.usageGuidelines} target="_blank" rel="noopener noreferrer">NASA usage guidelines ↗</a>
    </div>
    <div className="reel-guide-import">
      <label>Select the downloaded candidate MP4 (max 64 MiB)<input type="file" accept=".mp4,video/mp4"
        onChange={e=>{clear();setMedia(e.target.files?.[0]??null)}}/></label>
      <button type="button" disabled={!media||media.size>COMMUNITY_MAX_BYTES||busy} onClick={()=>void inspect()}>Inspect local media metadata and SHA-256</button>
      <button type="button" onClick={clear}>Clear inspection</button>
    </div>
    <p role="status">{busy?'Inspecting local file…':notice}</p>
    {receipt&&<label>Copy local technical receipt<textarea readOnly rows={10} style={{display:'block',width:'100%'}} value={receipt}/></label>}
    <p>Nothing is uploaded or automatically requested from NASA. A local file match is not established by its name or dimensions; verify the exact publisher bytes separately. No media playback or release authority is granted.</p>
  </section>
}
