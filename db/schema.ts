import { sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";
export const records = sqliteTable("fitness_records", {
  owner: text().notNull(),
  kind: text().notNull(),
  key: text().notNull(),
  payload: text().notNull(),
}, (t) => [primaryKey({ columns: [t.owner, t.kind, t.key] })]);
