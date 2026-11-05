import { getChatGPTUser } from "../chatgpt-auth";
import { get } from "../../lib/fitness-store";
import { sync } from "../../lib/whoop";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rpc = await request.json().catch(() => null) as {id?:unknown;method?:string;params?:{name?:string}} | null;
  const reply = (result: unknown) => Response.json({jsonrpc:"2.0",id:rpc?.id ?? null,result});
  const error = (code:number,message:string) => Response.json({jsonrpc:"2.0",id:rpc?.id ?? null,error:{code,message}});
  if (!rpc) return error(-32700,"Invalid JSON");
  if (rpc.method === "server/discover") return reply({supportedVersions:["2026-07-28"],capabilities:{tools:{}}});
  if (rpc.method === "tools/list") return reply({tools:[{
    name:"refresh_whoop",
    description:"Refresh the signed-in owner's WHOOP data in Fit Dashboard. Returns only the last successful sync timestamp.",
    inputSchema:{type:"object",properties:{},additionalProperties:false},
  }]});
  if (rpc.method !== "tools/call" || rpc.params?.name !== "refresh_whoop") return error(-32601,"Unknown method or tool");
  const user = await getChatGPTUser();
  if (!user) return error(-32001,"Sign in to Fit Dashboard");
  const content = (text:string,isError=false) => reply({content:[{type:"text",text}],isError});
  try {
    const before = await get(user.userId,"sync","whoop");
    if (!before?.connected) return content("Connect WHOOP in Fit Dashboard first.",true);
    await sync(user.userId);
    const after = await get(user.userId,"sync","whoop");
    if (after?.last === before.last) return content("A refresh is already running. Last successful sync: "+before.last);
    return content("WHOOP synced at "+after.last);
  } catch {
    return content("WHOOP refresh failed. Check the connection in Fit Dashboard.",true);
  }
}
