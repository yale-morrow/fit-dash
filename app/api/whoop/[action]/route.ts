import { cookies } from "next/headers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { config, configure, connectedOwners, disconnect, oauthBase, scope, sync, token } from "../../../../lib/whoop";
import { env } from "cloudflare:workers";
export const dynamic = "force-dynamic";
type Context = {params: Promise<{action:string}>};
const cookie = "fit-whoop-state";
const answer = (data:unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(req: Request, context: Context) {
  const {action} = await context.params;
  const user = await getChatGPTUser();
  if (!user) return answer({error:"Sign in to continue."},401);
  const url = new URL(req.url);
  const callback = url.origin+"/api/whoop/callback";
  const {client,secret} = await config(user.userId);
  if (action === "status") return answer({configured:Boolean(client&&secret),setupAvailable:Boolean(env.WHOOP_ENCRYPTION_KEY)});
  if (!client || !secret) return answer({error:"Add WHOOP developer credentials to the site settings first."},503);
  const jar = await cookies();
  if (action === "connect") {
    const state = crypto.randomUUID();
    jar.set(cookie,state,{httpOnly:true,secure:true,sameSite:"lax",path:"/api/whoop",maxAge:600});
    return Response.redirect(oauthBase+"/auth?"+new URLSearchParams({client_id:client,redirect_uri:callback,response_type:"code",scope,state}));
  }
  if (action !== "callback") return answer({error:"Unknown action."},404);
  const state = jar.get(cookie)?.value;
  jar.set(cookie,"",{path:"/api/whoop",maxAge:0});
  const code = url.searchParams.get("code");
  if (!state || state !== url.searchParams.get("state") || !code) return Response.redirect(url.origin+"/?whoop=authorization");
  try {
    await token(user.userId,{grant_type:"authorization_code",code,redirect_uri:callback});
    await sync(user.userId);
    return Response.redirect(url.origin+"/?whoop=connected");
  } catch {
    return Response.redirect(url.origin+"/?whoop=failed");
  }
}
export async function POST(req: Request, context: Context) {
  const {action} = await context.params;
  const url = new URL(req.url);
  const user = await getChatGPTUser();
  try {
    if (action === "background") {
      if (!env.WHOOP_SYNC_KEY || req.headers.get("Authorization") !== "Bearer "+env.WHOOP_SYNC_KEY) return answer({error:"Unauthorized."},401);
      for (const owner of await connectedOwners()) await sync(owner);
    } else {
      if (!user || req.headers.get("origin") !== url.origin) return answer({error:"Unauthorized."},401);
      if (action === "setup") {
        if (!env.WHOOP_ENCRYPTION_KEY) return answer({error:"Secure setup is unavailable."},503);
        const data = await req.json().catch(() => null) as {client?:unknown;secret?:unknown} | null;
        const client = typeof data?.client === "string" ? data.client.trim() : "";
        const secret = typeof data?.secret === "string" ? data.secret.trim() : "";
        if (!/^[a-f0-9-]{36}$/i.test(client) || !/^[A-Za-z0-9_-]{24,256}$/.test(secret)) return answer({error:"Check the WHOOP Client ID and Client Secret."},400);
        if ((await config(user.userId)).client) return answer({error:"Disconnect the existing WHOOP setup before replacing it."},409);
        await configure(user.userId,client,secret);
      }
      else if (action === "refresh") await sync(user.userId);
      else if (action === "disconnect") await disconnect(user.userId);
      else return answer({error:"Unknown action."},404);
    }
    return answer({ok:true});
  } catch (err) {
    return answer({error:err instanceof Error ? err.message : "WHOOP sync failed."},502);
  }
}
