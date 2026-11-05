import { getChatGPTUser } from "../../chatgpt-auth";
import { exerciseNames } from "../../../lib/program";
import { put, putMany, visible } from "../../../lib/fitness-store";

export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const day = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toJSON()?.slice(0,10) === v;
const finite = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return response({error:"Sign in to continue."},401);
  return response(await visible(user.userId));
}
export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return response({error:"Sign in to continue."},401);
  if (request.headers.get("origin") !== new URL(request.url).origin) return response({error:"Invalid origin."},403);
  const item = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!item || !day(item.date)) return response({error:"Choose a valid date."},400);
  const {kind,date,value,notes,exercise,sets} = item;
  if (kind === "weight" && finite(value,40,1000)) {
    await put(user.userId,kind,date,{value,notes:typeof notes === "string" ? notes.slice(0,250) : ""});
  } else if (kind === "steps" && finite(value,0,200000) && Number.isInteger(value)) {
    await put(user.userId,kind,date,{value});
  } else if (kind === "lift" && typeof exercise === "string" && exerciseNames.has(exercise) && Array.isArray(sets) && sets.length >= 1 && sets.length <= 12 &&
    sets.every(s => s && finite(s.load,0,3000) && Number.isInteger(s.reps) && finite(s.reps,1,200) && (s.rir === null || finite(s.rir,0,20)))) {
    await put(user.userId,kind,date+"|"+exercise,{exercise,sets:sets.map(({load,reps,rir}) => ({load,reps,rir}))});
  } else if (kind === "snapshot" && Array.isArray(value) && value.length <= 500 && value.every(r => r && day(r.date) &&
    ["recovery","hrv","rhr","sleep","sleepScore","strain"].every(k => r[k] === null || finite(r[k],0,1800)))) {
    await putMany(user.userId,"whoop-export",value.map(row=>[row.date,row]));
  } else return response({error:"Check your values and try again."},400);
  return response({ok:true});
}
