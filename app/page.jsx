"use client"

import { useEffect, useState } from "react"
import { supabase } from "../lib/supabase"

const fmt = d => new Date(d+"T12:00:00").toLocaleDateString("en-GB",{day:"numeric",month:"short"})
const percent=(a,b)=>b?Math.round(a/b*100):0
const CHRISTOPHER_ID="50cf808a-4493-4ab5-b9bd-e03ae312d7cc"

export default function Home(){
  const [auth,setAuth]=useState(null)
  const [profile,setProfile]=useState(null)
  const [sessions,setSessions]=useState([])
  const [progress,setProgress]=useState({})
  const [selected,setSelected]=useState(null)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState("")
  const [email,setEmail]=useState("")
  const [password,setPassword]=useState("")
  const [signup,setSignup]=useState(false)
  const [view,setView]=useState("runner")

  useEffect(()=>{
    supabase.auth.getSession().then(({data})=>{
      setAuth(data.session)
      if(data.session) load(data.session.user.id); else setLoading(false)
    })
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{
      setAuth(s)
      if(s) load(s.user.id)
      else { setProfile(null); setSessions([]); setProgress({}); setLoading(false) }
    })
    return ()=>subscription.unsubscribe()
  },[])

  async function load(uid){
    setLoading(true); setError("")

    const p=await supabase
      .from("profiles")
      .select("*")
      .eq("id",uid)
      .maybeSingle()

    if(p.error){
      setError(p.error.message)
      setLoading(false)
      return
    }

    const isCoach=p.data?.role==="coach"
    const progressUserId=isCoach?CHRISTOPHER_ID:uid

    const [s,pr]=await Promise.all([
      supabase.from("training_sessions").select("*").order("session_date").order("session_slot"),
      supabase.from("session_progress").select("*").eq("user_id",progressUserId)
    ])

    const err=s.error||pr.error
    if(err) setError(err.message)

    setProfile(p.data||null)
    setSessions(s.data||[])

    const map={}
    ;(pr.data||[]).forEach(x=>map[x.session_id]=x)
    setProgress(map)

    setView(isCoach?"coach":"runner")
    setLoading(false)
  }

  async function submitAuth(e){
    e.preventDefault(); setLoading(true); setError("")
    const res = signup
      ? await supabase.auth.signUp({email,password})
      : await supabase.auth.signInWithPassword({email,password})
    if(res.error){ setError(res.error.message); setLoading(false) }
    else if(signup){ setError("Account created. Check your email if confirmation is enabled, then sign in."); setLoading(false) }
  }

  async function toggle(s){
    if(!auth || profile?.role!=="runner" || s.session_type==="rest") return
    const cur=progress[s.id]
    const payload={
      session_id:s.id,
      user_id:auth.user.id,
      completed:!cur?.completed,
      completed_at:!cur?.completed?new Date().toISOString():null,
      runner_note:cur?.runner_note||null
    }
    const {data,error}=await supabase.from("session_progress").upsert(payload,{onConflict:"session_id,user_id"}).select().single()
    if(error) return setError(error.message)
    setProgress({...progress,[s.id]:data})
  }

  async function saveCoachNote(id,note){
    const {error}=await supabase.from("training_sessions").update({coach_note:note}).eq("id",id)
    if(error) return setError(error.message)
    setSessions(sessions.map(s=>s.id===id?{...s,coach_note:note}:s))
    setSelected({...selected,coach_note:note})
  }

  async function saveSessionEdits(e){
    e.preventDefault()
    if(profile?.role!=="coach") return
    const form=new FormData(e.currentTarget)
    const isThursday=selected.day_name==="Thursday"
    const updates={
      title:String(form.get("title")||"").trim(),
      distance_text:String(form.get("distance_text")||"").trim(),
      details:String(form.get("details")||"").trim(),
      session_date:String(form.get("session_date")||""),
      session_type:isThursday?"rest":String(form.get("session_type")||"run"),
      session_slot:String(form.get("session_slot")||"main")
    }
    if(!updates.title || !updates.session_date) return setError("Session title and date are required.")
    const {data,error}=await supabase
      .from("training_sessions")
      .update(updates)
      .eq("id",selected.id)
      .select()
      .single()
    if(error) return setError(error.message)
    setSessions(sessions.map(s=>s.id===selected.id?data:s))
    setSelected(data)
  }

  async function saveRunnerNote(id,note){
    const cur=progress[id]||{}
    const payload={session_id:id,user_id:auth.user.id,completed:!!cur.completed,completed_at:cur.completed_at||null,runner_note:note}
    const {data,error}=await supabase.from("session_progress").upsert(payload,{onConflict:"session_id,user_id"}).select().single()
    if(error) return setError(error.message)
    setProgress({...progress,[id]:data})
  }

  async function addSecondSession(s){
    if(profile?.role!=="coach") return
    if(s.day_name==="Thursday") return setError("Thursday is protected as a full rest day.")
    setError("")
    const payload={
      week_no:s.week_no,
      theme:s.theme,
      session_date:s.session_date,
      day_name:s.day_name,
      title:"Second session",
      distance_text:"—",
      details:"Add workout details…",
      session_type:"strength",
      session_slot:"pm"
    }
    const {data,error}=await supabase.from("training_sessions").insert(payload).select().single()
    if(error) return setError(error.message)
    setSessions([...sessions,data].sort((a,b)=>
      a.session_date.localeCompare(b.session_date) ||
      String(a.session_slot||"main").localeCompare(String(b.session_slot||"main"))
    ))
    setSelected(data)
  }

  async function deleteSession(s){
    if(profile?.role!=="coach") return
    if(s.day_name==="Thursday") return setError("Thursday rest cannot be deleted.")
    if(!window.confirm("Delete this session?")) return
    const {error}=await supabase.from("training_sessions").delete().eq("id",s.id)
    if(error) return setError(error.message)
    setSessions(sessions.filter(x=>x.id!==s.id))
    setSelected(null)
  }

  if(loading) return <main className="shell center">Loading training…</main>

  if(!auth) return <main className="shell authShell">
    <section className="brand">
      <div className="kicker">THE JESSICA RICHENS’</div>
      <h1>Training Program</h1>
      <p>Christopher · Nice → Cannes 2026</p>
    </section>
    <form className="login" onSubmit={submitAuth}>
      <h2>{signup?"Create account":"Welcome back"}</h2>
      <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
      <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength="6" required/></label>
      <button className="primary">{signup?"Create account":"Sign in"}</button>
      <button type="button" className="textButton" onClick={()=>setSignup(!signup)}>{signup?"Already have an account? Sign in":"Need an account? Sign up"}</button>
      {error&&<div className="error">{error}</div>}
    </form>
  </main>

  const active=sessions.filter(s=>s.session_type!=="rest")
  const done=active.filter(s=>progress[s.id]?.completed).length
  const weeks=[...new Set(sessions.map(s=>s.week_no))]

  return <main className="shell">
    <header className="header">
      <div><div className="kicker">THE JESSICA RICHENS’</div><h1>Training Program</h1><p>Christopher · Nice → Cannes · 8 Nov 2026</p></div>
      <button className="avatar" onClick={()=>supabase.auth.signOut()}>{profile?.role==="coach"?"C":"R"}</button>
    </header>

    <section className="hero">
      <span>PROGRAM PROGRESS</span>
      <strong>{percent(done,active.length)}%</strong>
      <small>{done} of {active.length} training sessions complete</small>
      <div className="bar"><i style={{width:percent(done,active.length)+"%"}}/></div>
    </section>

    {profile?.role==="coach" && <div className="switcher">
      <button className={view==="runner"?"active":""} onClick={()=>setView("runner")}>Runner view</button>
      <button className={view==="coach"?"active":""} onClick={()=>setView("coach")}>Coach mode</button>
    </div>}

    <section className="garmin">
      <div className="gicon">G</div>
      <div><b>Garmin Connect</b><small>Ready for official API connection</small></div>
      <span>COMING NEXT</span>
    </section>

    {error&&<div className="error">{error}</div>}

    {weeks.map(w=>{
      const ws=sessions.filter(s=>s.week_no===w)
    const runSessions=ws.filter(s=>s.session_type==="run"||s.session_type==="race")
const km=s=>parseFloat(String(s.distance_text||"0").replace(",","."))
const plannedKm=runSessions.reduce((total,s)=>total+(km(s)||0),0)
const completedKm=runSessions.filter(s=>progress[s.id]?.completed).reduce((total,s)=>total+(km(s)||0),0)
      return <section className="week" key={w}>
        <div className="weekHead">
          <div><span>WEEK {w}</span><h2>{ws[0]?.theme}</h2></div>
          <small>{fmt(ws[0]?.session_date)} – {fmt(ws[ws.length-1]?.session_date)}</small>
        </div>
        <div className="weekSummary">
  <span>Planned <b>{plannedKm} km</b></span>
  <span>Completed <b>{completedKm} km</b></span>
  <span>To go <b>{Math.max(plannedKm-completedKm,0)} km</b></span>
</div>
        {ws.map(s=>{
          const complete=progress[s.id]?.completed
          const typeLabel=s.session_type==="bike"?"BIKE":s.session_type==="strength"?"S&C":s.session_type==="race"?"RACE":""
          return <article key={s.id} className={`session ${s.session_type==="rest"?"rest":""} ${complete?"done":""}`} onClick={()=>setSelected(s)}>
            <div className="day">{s.day_name.slice(0,3).toUpperCase()}</div>
            <div className="copy">
              <b>{s.session_slot==="pm"?"PM · ":""}{s.title}</b>
              <small>{typeLabel?typeLabel+" · ":""}{s.distance_text!=="—"?s.distance_text+" · ":""}{s.details}</small>
            </div>
            {s.session_type==="rest"
              ? <div className="restMark">–</div>
              : profile?.role==="runner"
                ? <button className="check" onClick={e=>{e.stopPropagation();toggle(s)}}>{complete?"✓":"○"}</button>
                : <div className="check">{complete?"✓":"○"}</div>
            }
          </article>
        })}
      </section>
    })}

    {selected&&<div className="overlay" onClick={e=>e.target===e.currentTarget&&setSelected(null)}>
      <section className="sheet">
        <button className="close" onClick={()=>setSelected(null)}>×</button>
        <div className="kicker">{selected.day_name} · {fmt(selected.session_date)}{selected.session_slot==="pm"?" · PM":""}</div>
        <h2>{selected.title}</h2>
        <div className="distance">{selected.distance_text}</div>
        <p>{selected.details}</p>
        {selected.coach_note&&<div className="note"><b>Coach note</b><span>{selected.coach_note}</span></div>}

        {profile?.role==="runner"&&selected.session_type!=="rest"&&
          <button className="primary" onClick={()=>toggle(selected)}>
            {progress[selected.id]?.completed?"Mark incomplete":"Mark complete"}
          </button>
        }

        {profile?.role==="coach"&&view==="coach"&&<>
          <form className="editForm" onSubmit={saveSessionEdits}>
            <div className="editTitle">Edit session</div>
            <label>Session name
              <input name="title" defaultValue={selected.title} required/>
            </label>
            <div className="editGrid">
              <label>Distance / duration
                <input name="distance_text" defaultValue={selected.distance_text||""} placeholder="e.g. 12 km or 75 min"/>
              </label>
              <label>Type
                <select name="session_type" defaultValue={selected.session_type} disabled={selected.day_name==="Thursday"}>
                  <option value="run">Run</option>
                  <option value="bike">Bike</option>
                  <option value="rest">Rest</option>
                  <option value="race">Race</option>
                  <option value="strength">Strength</option>
                </select>
              </label>
            </div>
            <div className="editGrid">
              <label>Date
                <input name="session_date" type="date" defaultValue={selected.session_date} required/>
              </label>
              <label>Slot
                <select name="session_slot" defaultValue={selected.session_slot||"main"}>
                  <option value="main">Main / AM</option>
                  <option value="pm">PM / second session</option>
                </select>
              </label>
            </div>
            <label>Workout details
              <textarea name="details" defaultValue={selected.details||""} placeholder="Describe the session…"/>
            </label>
            <button className="primary" type="submit">Save session changes</button>
          </form>

          <label>Coach note
            <textarea defaultValue={selected.coach_note||""} onBlur={e=>saveCoachNote(selected.id,e.target.value)} placeholder="Add a note for Christopher…"/>
          </label>

          {progress[selected.id]?.runner_note&&
            <div className="note">
              <b>Christopher's feedback</b>
              <span>{progress[selected.id].runner_note}</span>
            </div>
          }

          {selected.day_name!=="Thursday"&&
            <button className="textButton" type="button" onClick={()=>addSecondSession(selected)}>+ Add second session on this day</button>
          }

          {selected.day_name!=="Thursday"&&
            <button className="textButton" type="button" onClick={()=>deleteSession(selected)}>Delete this session</button>
          }
        </>}

        {profile?.role==="runner"&&<label>Your note<textarea defaultValue={progress[selected.id]?.runner_note||""} onBlur={e=>saveRunnerNote(selected.id,e.target.value)} placeholder="How did it feel?"/></label>}
      </section>
    </div>}
  </main>
}
