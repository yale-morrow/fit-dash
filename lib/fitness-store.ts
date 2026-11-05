import { and, eq, ne } from "drizzle-orm";
import { records } from "../db/schema";
import { getDb } from "../db";

export async function put(owner: string, kind: string, key: string, data: unknown) {
  const payload = JSON.stringify(data);
  await getDb().insert(records).values({owner,kind,key,payload}).onConflictDoUpdate({
    target:[records.owner,records.kind,records.key],set:{payload},
  });
}
export async function get(owner: string, kind: string, key: string) {
  const row = await getDb().select().from(records).where(and(eq(records.owner,owner),eq(records.kind,kind),eq(records.key,key))).get();
  return row ? JSON.parse(row.payload) : null;
}
export async function visible(owner: string) {
  const rows = await getDb().select().from(records).where(and(eq(records.owner,owner),ne(records.kind,"token"))).all();
  return rows.map(({kind,key,payload}) => ({kind,key,data:JSON.parse(payload)}));
}
