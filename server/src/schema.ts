import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Single-row profile: the player's name, chosen accessories and minigame records.
export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  name: text("name").notNull().default(""),
  head: text("head").notNull().default("nada"),
  neck: text("neck").notNull().default("nada"),
  shirt: text("shirt").notNull().default("nada"),
  backpack: text("backpack").notNull().default("nada"),
  bestPingpong: integer("best_pingpong").notNull().default(0),
  futbolinWins: integer("futbolin_wins").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
