import { and, eq, ne } from "drizzle-orm";
import { records } from "../db/schema";
import { getDb } from "../db";

function upsert(owner: string, kind: string, key: string, data: unknown) {
  const payload = JSON.stringify(data);
  return getDb().insert(records).values({owner,kind,key,payload}).onConflictDoUpdate({
    target:[records.owner,records.kind,records.key],set:{payload},
  });
}
export async function put(owner: string, kind: string, key: string, data: unknown) {
  await upsert(owner,kind,key,data);
}
export async function putMany(owner: string, kind: string, entries: [string,unknown][]) {
  const [first,...rest] = entries.map(([key,value])=>upsert(owner,kind,key,value));
  if (first) await getDb().batch([first,...rest]);
}
export async function get(owner: string, kind: string, key: string) {
  const row = await getDb().select().from(records).where(and(eq(records.owner,owner),eq(records.kind,kind),eq(records.key,key))).get();
  return row ? JSON.parse(row.payload) : null;
}
export async function visible(owner: string) {
  const rows = await getDb().select().from(records).where(and(eq(records.owner,owner),ne(records.kind,"token"))).all();
  return rows.map(({kind,key,payload}) => ({kind,key,data:JSON.parse(payload)}));
}
