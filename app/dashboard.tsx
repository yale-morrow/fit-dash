"use client";
import { useEffect, useState } from "react";
import { pacificDate, program } from "../lib/program";
type SetLog = {load:number;reps:number;rir:number|null};
type Row = {kind:string;key:string;data:Record<string,any>};
type Fields = {load:string;reps:string;rir:string};
const weekdays = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const shiftDate=(date:string,days:number)=>new Date(Date.parse(date+"T12:00:00Z")+days*86400000).toISOString().slice(0,10);

function Lift({date,definition,rows,save}: {date:string;definition:[string,number,string,string];rows:Row[];save:(data:object)=>Promise<boolean>}) {
  const [options,count,range,target] = definition;
  const variants = options.split("|");
  const [choice,choose] = useState<string|null>(null);
  const [saving,setSaving] = useState(false);
  const [feedback,setFeedback] = useState("");
  const exercise = choice ?? variants.find(name=>rows.some(r=>r.kind==="lift" && r.key===date+"|"+name)) ?? variants[0];
  const existing = rows.find(r=>r.kind==="lift" && r.key===date+"|"+exercise);
  const previous = rows.filter(r=>r.kind==="lift" && r.data.exercise===exercise && r.key.slice(0,10)<date).sort((a,b)=>b.key.localeCompare(a.key))[0];
  const [draft,setDraft] = useState<Fields[] | null>(null);
  const initial: SetLog[] = existing?.data.sets ?? [];
  const sets = draft ?? Array.from({length:Math.max(count,initial.length)},(_,i)=>({
    load:String(initial[i]?.load??""),reps:String(initial[i]?.reps??""),rir:String(initial[i]?.rir??""),
  }));
  return <details className="lift"><summary><strong>{exercise}</strong><span>{existing ? "Saved · " : ""}{count} × {range} · {target} RIR</span></summary>
    <div className="lift-body">
      {variants.length>1 && <label>Exercise<select disabled={saving} value={exercise} onChange={e=>{choose(e.target.value);setDraft(null);setFeedback("");}}>{variants.map(v=><option key={v}>{v}</option>)}</select></label>}
      <p className="muted">{previous ? "Last "+previous.key.slice(0,10)+" · "+(previous.data.sets as SetLog[]).map(s=>s.load+" × "+s.reps+(s.rir===null?"":" @ "+s.rir+" RIR")).join(" / ") : "No sets logged for this exercise yet."}</p>
      <form onSubmit={async e=>{
        e.preventDefault();
        if (saving) return;
        const filled=sets.filter(s=>s.load!=="" || s.reps!=="" || s.rir!=="");
        if (!filled.length || filled.some(s=>s.load==="" || s.reps==="")) {
          setFeedback("Enter load and reps for each set you want to save. Use 0 lb for bodyweight.");
          return;
        }
        setSaving(true);
        try {
          if (await save({date,kind:"lift",exercise,sets:filled.map(s=>({load:Number(s.load),reps:Number(s.reps),rir:s.rir===""?null:Number(s.rir)}))})) {
            setDraft(null);
            setFeedback("Sets saved.");
          } else setFeedback("Couldn't save these sets. Check your entries and try again.");
        } finally {setSaving(false);}
      }}>
        <div className="set set-labels" aria-hidden="true"><span>#</span><span>Load (lb)</span><span>Reps</span><span>RIR</span></div>
        {sets.map((s,i)=><div className="set" key={i}><span>{i+1}</span>{(["load","reps","rir"] as const).map(k=><input key={k} disabled={saving} aria-label={k+" set "+(i+1)} type="number" inputMode={k==="reps"?"numeric":"decimal"} min={k==="reps"?1:0} max={k==="load"?3000:k==="reps"?200:20} step={k==="reps"?1:"any"} value={s[k]} onChange={e=>{setFeedback("");setDraft(sets.map((v,j)=>i===j?{...v,[k]:e.target.value}:v));}}/>)}</div>)}
        <div className="actions"><button disabled={saving}>{saving?"Saving…":"Save sets"}</button>
          <button type="button" className="secondary" disabled={saving||sets.length>=12} onClick={()=>setDraft([...sets,{load:"",reps:"",rir:""}])}>Add set</button>
          {previous && <button type="button" className="secondary" disabled={saving} onClick={()=>setDraft(sets.map((s,i)=>({...s,load:s.load||String(previous.data.sets[i]?.load??"")})))}>Fill last loads</button>}
        </div>
        {feedback && <p className="muted" role="status">{feedback}</p>}
      </form>
    </div>
  </details>;
}
export default function Dashboard() {
  const [today,setToday] = useState(()=>pacificDate());
  const [date,setDate] = useState(today);
  const [rows,setRows] = useState<Row[]>([]);
  const [loaded,setLoaded] = useState(false);
  const [message,setMessage] = useState("");
  const [configured,setConfigured] = useState(false);
  const [setupAvailable,setSetupAvailable] = useState(false);
  async function refresh() {
    try {
      const res=await fetch("/api/fitness",{cache:"no-store"});
      if (!res.ok) throw new Error();
      setRows(await res.json());setLoaded(true);
    } catch {setMessage("Couldn’t load your data. Try reloading.");}
  }
  useEffect(()=>{
    void refresh();
    fetch("/api/whoop/status").then(r=>r.json() as Promise<{configured?:boolean;setupAvailable?:boolean}>).then(d=>{
      setConfigured(Boolean(d.configured));setSetupAvailable(Boolean(d.setupAvailable));
    }).catch(()=>{});
    const status=new URLSearchParams(location.search).get("whoop");
    if (status) setMessage(status==="connected"?"WHOOP connected.": "WHOOP connection or initial sync failed. Try connecting again.");
    const interval=setInterval(()=>{
      if (document.visibilityState==="visible") void refresh();
      const next=pacificDate();
      setToday(old=>{if(next!==old) setDate(d=>d===old?next:d);return next;});
    },30000);
    const focus=()=>void refresh();
    window.addEventListener("focus",focus);
    return ()=>{clearInterval(interval);window.removeEventListener("focus",focus);};
  },[]);
  async function send(path:string,data:object) {
    try {
      const res=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      const body=await res.json() as {error?:string};
      if (!res.ok) throw new Error(body.error);
      await refresh();setMessage("Saved.");return true;
    } catch(e){setMessage(e instanceof Error?e.message:"Couldn’t save.");return false;}
  }
  const save=(data:object)=>send("/api/fitness",data);
  const dayIndex=(new Date(date+"T12:00:00Z").getUTCDay()+6)%7;
  const workout=program[dayIndex];
  const loggedCount=workout.exercises.filter(([names])=>names.split("|").some(name=>rows.some(r=>r.kind==="lift" && r.key===date+"|"+name))).length;
  const days=new Map(rows.filter(r=>r.kind==="whoop-export").map(r=>[r.key,r.data]));
  for(const r of rows.filter(r=>r.kind==="whoop-live")) days.set(r.key,r.data);
  const recovery=days.get(today);
  const previousDay=new Date(new Date(today+"T12:00:00Z").getTime()-86400000).toISOString().slice(0,10);
  const yesterday=days.get(previousDay);
  const flags=[];
  if(typeof recovery?.recovery==="number" && recovery.recovery<34) flags.push("WHOOP recovery is low today.");
  if(typeof recovery?.sleepScore==="number" && recovery.sleepScore<70) flags.push("Sleep performance was below 70%.");
  if(typeof yesterday?.strain==="number" && yesterday.strain>=15) flags.push("Yesterday was a higher-strain day.");
  const effort=!recovery || (recovery.recovery==null && recovery.sleepScore==null) ? "Waiting for today’s recovery or sleep" : flags.length>=2 || (recovery.recovery!=null && recovery.recovery<34) ? "Ease off · leave 2–3 reps in reserve" : flags.length ? "Start conservatively · reassess after warm-up" : "Train as planned";
  const weight=rows.filter(r=>r.kind==="weight").sort((a,b)=>a.key.localeCompare(b.key)).slice(-30);
  const last=weight.at(-1);
  const vals=weight.map(r=>Number(r.data.value));
  const max=Math.max(...vals)+1,min=Math.min(...vals)-1;
  const times=weight.map(r=>Date.parse(r.key));
  const points=vals.map((v,i)=>[times.length===1?250:15+470*(times[i]-times[0])/(times.at(-1)!-times[0]),105-90*(v-min)/(max-min)]);
  const conn=rows.find(r=>r.kind==="sync")?.data;
  const steps=rows.find(r=>r.kind==="steps" && r.key===today)?.data.value;
  const fmt=(n:number|null|undefined,unit:string)=>n==null?"—":String(Math.round(n*10)/10)+unit;
  const recoveryScore=typeof recovery?.recovery==="number" ? recovery.recovery : null;
  const recoveryTone=recoveryScore===null ? "unknown" : recoveryScore<34 ? "low" : recoveryScore<67 ? "moderate" : "high";
  const dateLabel=new Intl.DateTimeFormat("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(today+"T12:00:00Z"));
  return <main>
    <header className="hero">
      <div className="hero-top">
        <p className="kicker"><span className="brand-mark" aria-hidden="true">FD</span> PERSONAL TRAINING LOG</p>
        <time dateTime={today}>{dateLabel}</time>
      </div>
      <div className="hero-content">
        <div><h1>Fit Dashboard<span>.</span></h1><p className="hero-caption">Workout plan, recovery, and progress.</p></div>
        <span className="sync-badge" data-connected={Boolean(conn?.connected)}>{conn?.connected?"WHOOP connected":loaded?"WHOOP disconnected":"Checking WHOOP"}</span>
      </div>
    </header>
    {message && <div className="notice" role="status">{message}<button onClick={()=>setMessage("")} aria-label="Dismiss message">×</button></div>}
    <div className="grid">
      <section className="card workout" aria-label="Training"><div className="heading"><div><p className="kicker">{date===today?"TODAY’S WORKOUT":"WORKOUT LOG"}</p><h2>{workout.title}</h2></div><input aria-label="Workout date" type="date" value={date} onChange={e=>{if(e.target.value)setDate(e.target.value);}}/></div>
        <nav className="week" aria-label="Weekly training split">{weekdays.map((day,i)=>{
          const dayDate=shiftDate(date,i-dayIndex);
          return <button type="button" key={day} aria-label={day+" · "+program[i].title} aria-pressed={i===dayIndex} aria-current={dayDate===today?"date":undefined} onClick={()=>setDate(dayDate)}>{day.slice(0,3)}</button>;
        })}</nav>
        {date!==today && <button type="button" className="secondary today-button" onClick={()=>setDate(today)}>Back to today</button>}
        {workout.note && <p className="muted">{workout.note}</p>}
        {date>="2026-11-02" && date<"2026-11-16" && <p className="muted">Ramp week {date<"2026-11-09"?1:2} · Full program targets shown. Log the sets you actually do.</p>}
        {workout.exercises.length>0 && <div className="logger-heading"><h3>Log workout</h3><span>{loggedCount} of {workout.exercises.length} exercises logged</span></div>}
        {workout.exercises.length>0 && <p className="muted">Tap an exercise to enter load, reps, and optional reps in reserve.</p>}
        {workout.exercises.map(e=><Lift key={date+"|"+e[0]} date={date} definition={e} rows={rows} save={save}/>)}
      </section>
      <section className="card recovery-card"><p className="kicker">WHOOP / LAST NIGHT</p><h2>Recovery & sleep</h2>
        <div className="readiness" data-tone={recoveryTone}>
          <svg viewBox="0 0 80 80" aria-hidden="true"><circle className="ring-track" cx="40" cy="40" r="34"/><circle className="ring-value" cx="40" cy="40" r="34" pathLength="100" strokeDasharray={Math.max(0,Math.min(100,recoveryScore??0))+" 100"}/></svg>
          <div><small>Recovery score</small><strong>{fmt(recoveryScore,"%")}</strong></div>
        </div>
        <div className="metrics">{[["Sleep",recovery?.sleep==null?"—":Math.floor(recovery.sleep/60)+"h "+(recovery.sleep%60)+"m"],["Sleep score",fmt(recovery?.sleepScore,"%")],["HRV",fmt(recovery?.hrv," ms")],["Resting HR",fmt(recovery?.rhr," bpm")],["Day strain",fmt(recovery?.strain,"")]].map(([label,value])=><div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
        <div className="effort">
        <p className="kicker">EFFORT GUIDANCE</p><h3>{effort}</h3>
        {flags.length>0 && <ul>{flags.map(f=><li key={f}>{f}</li>)}</ul>}
        <p className="muted">Dashboard guidance based on available data. WHOOP’s official Strain Target is in the WHOOP app.</p>
        </div>
        <details><summary>WHOOP connection & import</summary>
          <p className="muted">{conn?.connected ? "Last synced "+new Date(conn.last).toLocaleString() : configured ? "Ready to authorize." : "Developer credentials needed for live sync."}</p>
          {setupAvailable && !configured && <form className="inline" autoComplete="off" onSubmit={async e=>{
            e.preventDefault();
            const form=e.currentTarget;
            const f=new FormData(form);
            if(await send("/api/whoop/setup",{client:f.get("client"),secret:f.get("secret")})){
              form.reset();setConfigured(true);setMessage("WHOOP credentials saved. Select Connect WHOOP to authorize.");
            }
          }}>
            <input aria-label="WHOOP Client ID" name="client" placeholder="Client ID" required maxLength={36}/>
            <input aria-label="WHOOP Client Secret" name="secret" type="password" autoComplete="new-password" placeholder="Client Secret" required maxLength={256}/>
            <button>Save WHOOP credentials</button>
          </form>}
          {configured && !conn?.connected && <a href="/api/whoop/connect">Connect WHOOP</a>}
          {configured && <div className="actions">{conn?.connected && <button onClick={()=>send("/api/whoop/refresh",{})}>Refresh WHOOP</button>}<button className="secondary" onClick={async()=>{if(await send("/api/whoop/disconnect",{}))setConfigured(false);}}>Clear WHOOP connection</button></div>}
          <label>Import physiological_cycles.csv<input type="file" accept=".csv" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value="";
            if(!file)return;
            const [header,...lines]=(await file.text()).trim().split(/\r?\n/);
            if(!header.includes("Recovery score %")||!header.includes("Wake onset")){setMessage("Choose your WHOOP physiological_cycles.csv.");return;}
            const number=(s:string)=>s?.trim()?Number(s):null;
            const values=lines.filter(Boolean).map(l=>{
              const r=l.split(",");
              return {date:(r[13]||r[0]).slice(0,10),recovery:number(r[3]),hrv:number(r[5]),rhr:number(r[4]),sleep:number(r[16]),sleepScore:number(r[14]),strain:number(r[8])};
            }).sort((a,b)=>Number(a.sleep!==null)-Number(b.sleep!==null));
            for(let i=0;i<values.length;i+=100) if(!await save({kind:"snapshot",date:today,value:values.slice(i,i+100)})) return;
            setMessage("WHOOP history imported.");
          }}/></label>
        </details>
      </section>
      <section className="card weight-card"><p className="kicker">BODY WEIGHT / LB</p><h2>{last?last.data.value+" lb":"Weight trend"}</h2>
        {points.length>0 ? <><svg viewBox="0 0 500 120" role="img" aria-label="Weight history in pounds"><polyline fill="none" stroke="currentColor" strokeWidth="3" points={points.map(p=>p.join(",")).join(" ")}/>{points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill="currentColor"><title>{weight[i].key} · {vals[i]} lb</title></circle>)}</svg><div className="axis"><span>{weight[0].key}</span><span>{last?.key}</span></div></> : <p className="muted">{loaded?"Log a weigh-in to start the graph.":"Loading…"}</p>}
        <form className="inline" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);if(await save({kind:"weight",date:f.get("date"),value:Number(f.get("weight")),notes:f.get("notes")}))form.reset();}}>
          <input aria-label="Weigh-in date" name="date" type="date" key={today} defaultValue={today} required/><input aria-label="Weight in pounds" name="weight" type="number" min="40" max="1000" step=".1" placeholder="Weight (lb)" required/><input aria-label="Weigh-in note" name="notes" placeholder="Note (optional)"/><button>Save weight</button>
        </form>
      </section>
      <section className="card steps-card"><p className="kicker">DAILY MOVEMENT</p><h2>{steps==null?"—":Number(steps).toLocaleString()} steps</h2><p className="muted">Enter today’s Apple Health total.</p>
        <form className="inline" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);if(await save({kind:"steps",date:today,value:Number(f.get("steps"))}))form.reset();}}>
          <input aria-label="Today’s steps" name="steps" type="number" min="0" max="200000" step="1" required placeholder="Steps"/><button>Save steps</button>
        </form>
      </section>
    </div>
  </main>;
}
