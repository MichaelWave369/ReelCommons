import { useEffect, useRef, useState } from 'react'
import { emptyGuideRows, guideRows, readGuideBundle, stepGuideChannel, GUIDE_MAX_BYTES } from './reelGuide'
import type { GuideSession } from './reelGuide'
import { stationIdentity } from './reelStationIdentity'
import type { CSSProperties } from 'react'
import './reel-archive-guide.css'

const label = { empty: 'Not programmed', blocked: 'Review blocked', planned: 'Local plan only',
  'outside-window': 'Outside plan window' }
const utc = (ms: number | null) => ms === null ? '—' : new Date(ms).toISOString().slice(11, 19) + ' UTC'
export default function ReelArchiveGuide() {
  const [session, setSession] = useState<GuideSession | null>(null)
  const [rows, setRows] = useState(emptyGuideRows)
  const [selected, setSelected] = useState(51)
  const [filter, setFilter] = useState('all')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [crt, setCrt] = useState(false)
  const generation = useRef(0)
  useEffect(() => {
    if (!session) return
    let active = true
    let busy = false
    const refresh = async () => {
      if (busy) return
      busy = true
      try {
        const next = await guideRows(session, Date.now())
        if (active) setRows(next)
      } catch {
        if (active) { setRows(emptyGuideRows()); setNotice('Local guide calculation failed.') }
      } finally { busy = false }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 1000)
    return () => { active = false; window.clearInterval(timer) }
  }, [session])
  useEffect(() => () => { generation.current++ }, [])
  const visible = rows.filter(r => filter === 'all' || r.category === filter)
  const current = visible.find(r => r.channel === selected) ?? visible[0]
  const channels = visible.map(r => r.channel)
  const identity = stationIdentity(current?.channel)
  function step(direction: -1 | 1) {
    const next = stepGuideChannel(channels, current?.channel ?? selected, direction)
    if (next !== null) setSelected(next)
  }
  function clear() {
    generation.current++
    setSession(null); setRows(emptyGuideRows()); setLoading(false); setNotice('')
  }
  async function load(file: File) {
    clear()
    const token = generation.current
    setLoading(true)
    try {
      const parsed = file.size <= GUIDE_MAX_BYTES ? await readGuideBundle(await file.text()) : null
      if (token !== generation.current) return
      if (!parsed) { setNotice('Invalid or oversized local guide bundle. No plan loaded.'); return }
      setSession(parsed)
      setNotice('Local plan loaded. Review records, territory and media rights are not authenticated.')
    } catch {
      if (token === generation.current) setNotice('Could not read local guide bundle.')
    } finally {
      if (token === generation.current) setLoading(false)
    }
  }
  return <section className="reel-archive-guide" id="reel-archive-guide" aria-labelledby="reel-archive-title">
    <header><span>REEL REWIND / BROADCAST369</span><h3 id="reel-archive-title">Archive television guide</h3>
      <p>12 reserved stations · NOT ON AIR · separate from RCTV CH 001–050.</p></header>
    <div className="reel-guide-screen">
      {identity && <div key={identity.channel} className={`reel-station-ident${crt ? ' reel-station-crt' : ''}`} style={{'--station-accent':identity.accent} as CSSProperties}>
        <span className="reel-ident-kicker">REEL / STATION ID PREVIEW</span>
        <span className="reel-ident-symbol" aria-hidden="true">{identity.symbol}</span>
        <b>{identity.wordmark}</b><span>{identity.tagline}</span>
      </div>}
      <span>CH {String(current?.channel ?? 51).padStart(3, '0')} / {current?.name}</span>
      <strong>{current?.current ?? (current ? label[current.status] : 'No station')}</strong>
      <p>{current?.description}</p>
      <div>NOW: {current?.current ?? 'No scheduled program'} · NEXT: {current?.next ?? 'Not scheduled'}</div>
      {current?.startsAtMs != null && <div>{utc(current.startsAtMs)} to {utc(current.endsAtMs)} · elapsed {Math.floor((current.offsetMs ?? 0)/1000)}s</div>}
      <small>Planning preview only. No media player or public broadcast.</small>
    </div>
    <div className="reel-guide-controls" role="group" aria-label="Archive channel navigation">
      <button type="button" onClick={()=>step(-1)}>CH −</button>
      <button type="button" onClick={()=>step(1)}>CH +</button>
      <button type="button" disabled={channels.length < 2} onClick={()=>{
        const other = channels.filter(c => c !== current?.channel)
        if (other.length) setSelected(other[Math.floor(Math.random()*other.length)])
      }}>Surprise me</button>
      <button type="button" aria-pressed={crt} onClick={()=>setCrt(v=>!v)}>CRT texture: {crt ? 'On' : 'Off'}</button>
      <label>Category <select value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">All stations</option>
        {rows.map(r=><option key={r.channel} value={r.category}>{r.category}</option>)}
      </select></label>
    </div>
    <div className="reel-guide-grid" role="group" aria-label="Reserved archive stations">
      {visible.map(r=><button type="button" key={r.channel} aria-pressed={current?.channel===r.channel}
        onClick={()=>setSelected(r.channel)}>
        <small>CH {String(r.channel).padStart(3,'0')} · {label[r.status]}</small>
        <b>{r.name}</b><span>{r.current ?? r.description}</span>
        <span>Next: {r.next ?? 'Not scheduled'}</span>
      </button>)}
    </div>
    <div className="reel-guide-import">
      <label>Inspect a local guide bundle (JSON, max 1 MiB)
        <input type="file" accept=".json,application/json" onChange={e=>{
          const file=e.target.files?.[0]; e.target.value=''; if(file) void load(file)
        }}/></label>
      <button type="button" onClick={clear}>Clear local plan</button>
      <p>No uploads, accounts, automatic media requests or persisted imports. Time follows this device's UTC clock.</p>
      {loading && <p role="status">Inspecting local bundle…</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  </section>
}
