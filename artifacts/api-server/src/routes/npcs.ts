import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, sessionsTable, npcsTable } from "@workspace/db";
import {
  ListNpcsParams, ListNpcsQueryParams,
  CreateNpcParams, CreateNpcBody,
  UpdateNpcParams, UpdateNpcBody,
  DeleteNpcParams, DeleteNpcBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

const ATTRIBUTE_KEYS = ["forca", "resistencia", "destreza", "inteligencia", "carisma", "percepcao", "furtividade", "iniciativa"];

function randomAttr(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomAttributes(min = 5, max = 20): Record<string, number> {
  return Object.fromEntries(ATTRIBUTE_KEYS.map(k => [k, randomAttr(min, max)]));
}

function formatNpc(n: typeof npcsTable.$inferSelect) {
  return {
    id: n.id,
    sessionId: n.sessionId,
    name: n.name,
    maxHp: n.maxHp,
    currentHp: n.currentHp,
    pinColor: n.pinColor,
    pinImageUrl: n.pinImageUrl,
    attributes: n.attributes,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

router.get("/sessions/:sessionId/npcs", async (req, res): Promise<void> => {
  const params = ListNpcsParams.safeParse(req.params);
  const query = ListNpcsQueryParams.safeParse(req.query);
  if (!params.success || !query.success) { res.status(400).json({ error: "Parâmetros inválidos" }); return; }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  const isMaster = query.data.token === session.masterToken;
  const npcs = await db.select().from(npcsTable).where(eq(npcsTable.sessionId, params.data.sessionId));

  res.json(npcs.map(formatNpc));
});

router.post("/sessions/:sessionId/npcs", async (req, res): Promise<void> => {
  const params = CreateNpcParams.safeParse(req.params);
  const parsed = CreateNpcBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Dados inválidos" }); return; }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  if (parsed.data.token !== session.masterToken) {
    res.status(403).json({ error: "Apenas o mestre pode criar PNJs" });
    return;
  }

  const shouldRandomize = parsed.data.randomize === true;
  const min = parsed.data.randomizeMin ?? 5;
  const max = parsed.data.randomizeMax ?? 20;

  const attributes = shouldRandomize
    ? randomAttributes(min, max)
    : (parsed.data.attributes ?? randomAttributes(min, max));

  const [npc] = await db.insert(npcsTable).values({
    sessionId: params.data.sessionId,
    name: parsed.data.name,
    maxHp: parsed.data.maxHp,
    currentHp: parsed.data.currentHp,
    pinColor: parsed.data.pinColor ?? null,
    pinImageUrl: parsed.data.pinImageUrl ?? null,
    attributes,
  }).returning();

  res.status(201).json(formatNpc(npc));
});

router.put("/sessions/:sessionId/npcs/:npcId", async (req, res): Promise<void> => {
  const params = UpdateNpcParams.safeParse(req.params);
  const parsed = UpdateNpcBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Dados inválidos" }); return; }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  if (parsed.data.token !== session.masterToken) {
    res.status(403).json({ error: "Apenas o mestre pode editar PNJs" });
    return;
  }

  const [npc] = await db.select().from(npcsTable)
    .where(and(eq(npcsTable.id, params.data.npcId), eq(npcsTable.sessionId, params.data.sessionId)));
  if (!npc) { res.status(404).json({ error: "PNJ não encontrado" }); return; }

  const updates: Record<string, unknown> = {};
  if (parsed.data.name != null) updates.name = parsed.data.name;
  if (parsed.data.maxHp != null) updates.maxHp = parsed.data.maxHp;
  if (parsed.data.currentHp != null) updates.currentHp = parsed.data.currentHp;
  if (parsed.data.pinColor !== undefined) updates.pinColor = parsed.data.pinColor;
  if (parsed.data.pinImageUrl !== undefined) updates.pinImageUrl = parsed.data.pinImageUrl;
  if (parsed.data.attributes != null) updates.attributes = parsed.data.attributes;

  const [updated] = await db.update(npcsTable).set(updates)
    .where(eq(npcsTable.id, params.data.npcId)).returning();

  res.json(formatNpc(updated));
});

router.delete("/sessions/:sessionId/npcs/:npcId", async (req, res): Promise<void> => {
  const params = DeleteNpcParams.safeParse(req.params);
  const parsed = DeleteNpcBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Dados inválidos" }); return; }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  if (parsed.data.token !== session.masterToken) {
    res.status(403).json({ error: "Apenas o mestre pode deletar PNJs" });
    return;
  }

  await db.delete(npcsTable)
    .where(and(eq(npcsTable.id, params.data.npcId), eq(npcsTable.sessionId, params.data.sessionId)));

  res.sendStatus(204);
});

export default router;
