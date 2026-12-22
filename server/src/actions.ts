import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

const accessory = z.string().trim().min(1).max(24);

const profileResponse = z.object({
  name: z.string(),
  head: z.string(),
  neck: z.string(),
  shirt: z.string(),
  backpack: z.string(),
  bestPingpong: z.number(),
  futbolinWins: z.number(),
});

type ProfileOut = z.infer<typeof profileResponse>;

const EMPTY: ProfileOut = {
  name: "",
  head: "nada",
  neck: "nada",
  shirt: "nada",
  backpack: "nada",
  bestPingpong: 0,
  futbolinWins: 0,
};

async function loadProfile(ctx: Ctx): Promise<ProfileOut> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.profile).where(eq(schema.profile.id, 1)).limit(1);
  const row = rows[0];
  if (!row) return { ...EMPTY };
  return {
    name: row.name,
    head: row.head,
    neck: row.neck,
    shirt: row.shirt,
    backpack: row.backpack,
    bestPingpong: row.bestPingpong,
    futbolinWins: row.futbolinWins,
  };
}

async function upsertProfile(ctx: Ctx, patch: Partial<typeof schema.profile.$inferInsert>) {
  const db = ctx.db<typeof schema>();
  const values = { id: 1, ...patch, updatedAt: new Date() };
  await db
    .insert(schema.profile)
    .values(values)
    .onConflictDoUpdate({ target: schema.profile.id, set: values });
  ctx.invalidateQueries();
  return loadProfile(ctx);
}

export const Actions = {
  getProfile: defineAction({
    description: "Devuelve el personaje guardado (nombre, accesorios y récords de minijuegos) de La casa.",
    request: z.object({}),
    response: profileResponse,
    async handler(ctx) {
      return loadProfile(ctx);
    },
  }),

  saveProfile: defineAction({
    description: "Guarda el nombre y los accesorios del personaje de La casa para que persistan al recargar.",
    request: z.object({
      name: z.string().trim().min(1, "Escribe tu nombre para guardar tu personaje.").max(24),
      head: accessory,
      neck: accessory,
      shirt: accessory,
      backpack: accessory,
    }),
    response: profileResponse,
    async handler(ctx, args) {
      return upsertProfile(ctx, {
        name: args.name,
        head: args.head,
        neck: args.neck,
        shirt: args.shirt,
        backpack: args.backpack,
      });
    },
  }),

  saveScore: defineAction({
    description: "Actualiza los récords de minijuegos de La casa (mejor racha de ping pong o victoria al futbolín).",
    request: z.object({
      pingpong: z.number().int().min(0).max(100000).optional(),
      futbolinWin: z.boolean().optional(),
    }),
    response: profileResponse,
    async handler(ctx, args) {
      const current = await loadProfile(ctx);
      return upsertProfile(ctx, {
        bestPingpong: Math.max(current.bestPingpong, args.pingpong ?? 0),
        futbolinWins: current.futbolinWins + (args.futbolinWin ? 1 : 0),
      });
    },
  }),
} satisfies ActionsModule;
