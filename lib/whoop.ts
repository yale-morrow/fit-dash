import { env } from "cloudflare:workers";
import { eq, and, sql } from "drizzle-orm";
import { records } from "../db/schema";
import { getDb } from "../db";
import { get, put, putMany } from "./fitness-store";
import { pacificDate } from "./program";

const base = "https://api.prod.whoop.com";
export const oauthBase = base + "/oauth/oauth2";
export const scope = "offline read:cycles read:recovery read:sleep read:workout";
export async function config(owner: string) {
  const saved = await get(owner,"token","configuration");
  if (saved) return await unseal(saved) as {client:string;secret:string};
  return {client:env.WHOOP_CLIENT_ID, secret:env.WHOOP_CLIENT_SECRET};
}
type Token = {access_token:string;refresh_token:string;expires_at:number};
async function crypt() {
  const secret = env.WHOOP_ENCRYPTION_KEY ?? env.WHOOP_CLIENT_SECRET;
  if (!secret) throw new Error("WHOOP configuration missing.");
  const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw",hash,"AES-GCM",false,["encrypt","decrypt"]);
}
async function seal(data: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({name:"AES-GCM",iv},await crypt(),new TextEncoder().encode(JSON.stringify(data)));
  return {iv:[...iv],sealed:btoa(String.fromCharCode(...new Uint8Array(sealed)))};
}
async function unseal(data: {iv:number[];sealed:string}) {
  const bytes = Uint8Array.from(atob(data.sealed),c=>c.charCodeAt(0));
  const decoded = await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(data.iv)},await crypt(),bytes);
  return JSON.parse(new TextDecoder().decode(decoded));
}
export async function configure(owner: string, client: string, secret: string) {
  await put(owner,"token","configuration",await seal({client,secret}));
}
export async function token(owner: string, params: Record<string,string>) {
  const {client,secret} = await config(owner);
  if (!client || !secret) throw new Error("WHOOP configuration missing.");
  const res = await fetch(oauthBase+"/token",{method:"POST",body:new URLSearchParams({...params,client_id:client,client_secret:secret})});
  if (!res.ok) throw new Error("WHOOP token request failed ("+res.status+").");
  const result = await res.json() as {access_token:string;refresh_token?:string;expires_in:number};
  const refresh = result.refresh_token ?? params.refresh_token;
  if (!result.access_token || !refresh) throw new Error("WHOOP did not return offline access.");
  const data: Token = {access_token:result.access_token,refresh_token:refresh,expires_at:Date.now()+result.expires_in*1000};
  await put(owner,"token","whoop",await seal(data));
  return data;
}
async function stored(owner: string): Promise<Token | null> {
  const data = await get(owner,"token","whoop");
  if (!data) return null;
  return unseal(data);
}
async function collection(path: string, access: string) {
  const entries = [];
  let next: string | null = null;
  do {
    const url = new URL(base+"/developer/v2/"+path);
    url.searchParams.set("start",new Date(Date.now()-35*86400000).toISOString());
    url.searchParams.set("limit","25");
    if (next) url.searchParams.set("nextToken",next);
    const res = await fetch(url,{headers:{Authorization:"Bearer "+access}});
    if (!res.ok) throw new Error("WHOOP data request failed ("+res.status+").");
    const body = await res.json() as {records:Record<string,any>[];next_token?:string};
    entries.push(...body.records);
    next = body.next_token || null;
  } while (next);
  return entries;
}
export async function sync(owner: string) {
  const lock = String(Date.now());
  const lease = await getDb().insert(records).values({owner,kind:"token",key:"lease",payload:lock}).onConflictDoUpdate({
    target:[records.owner,records.kind,records.key],set:{payload:lock},
    setWhere:sql`cast(${records.payload} as integer) < ${Date.now()-300000}`,
  }).returning({key:records.key});
  if (!lease.length) return;
  try {
    let credentials = await stored(owner);
    if (!credentials) throw new Error("Connect WHOOP first.");
    if (credentials.expires_at < Date.now()+60000) {
      credentials = await token(owner,{grant_type:"refresh_token",refresh_token:credentials.refresh_token,scope:"offline"});
    }
    const [cycles,sleep,recovery,workouts] = await Promise.all(["cycle","activity/sleep","recovery","activity/workout"].map(p=>collection(p,credentials.access_token)));
    const byCycle = new Map(recovery.map(r=>[r.cycle_id,r.score]));
    const main = new Map(sleep.filter(s=>!s.nap).map(s=>[s.cycle_id,s]));
    const workoutDays = new Map<string,number>();
    for (const w of workouts) {
      if (w.start && typeof w.score?.strain === "number") {
        const date = pacificDate(new Date(w.start));
        workoutDays.set(date,Math.max(workoutDays.get(date) ?? 0,w.score.strain));
      }
    }
    const capturedDates = new Set<string>();
    const updates: [string,unknown][] = [];
    const ordered = [...cycles].sort((a,b)=>Number(main.has(b.id))-Number(main.has(a.id)));
    for (const c of ordered) {
      const s = main.get(c.id);
      const r = byCycle.get(c.id);
      const date = pacificDate(new Date(s?.end ?? c.start));
      if (capturedDates.has(date)) continue;
      capturedDates.add(date);
      const stage = s?.score?.stage_summary;
      updates.push([date,{
        date,recovery:r?.recovery_score ?? null,hrv:r?.hrv_rmssd_milli ?? null,rhr:r?.resting_heart_rate ?? null,
        sleep:stage ? Math.round(((stage.total_light_sleep_time_milli??0)+(stage.total_slow_wave_sleep_time_milli??0)+(stage.total_rem_sleep_time_milli??0))/60000) : null,
        sleepScore:s?.score?.sleep_performance_percentage ?? null,strain:c.score?.strain ?? null,workoutStrain:workoutDays.get(date) ?? null,
      }]);
    }
    await putMany(owner,"whoop-live",updates);
    await put(owner,"sync","whoop",{connected:true,last:new Date().toISOString()});
  } finally {
    await getDb().delete(records).where(and(eq(records.owner,owner),eq(records.kind,"token"),eq(records.key,"lease"),eq(records.payload,lock)));
  }
}
export async function disconnect(owner: string) {
  await getDb().delete(records).where(and(eq(records.owner,owner),eq(records.kind,"token")));
  await put(owner,"sync","whoop",{connected:false});
}
export async function connectedOwners() {
  const rows = await getDb().select({owner:records.owner}).from(records).where(and(eq(records.kind,"token"),eq(records.key,"whoop")));
  return rows.map(r=>r.owner);
}
