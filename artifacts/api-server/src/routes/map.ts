import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, sessionsTable, mapsTable } from "@workspace/db";
import {
  GetMapParams, GetMapQueryParams,
  UpdateMapParams, UpdateMapBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/sessions/:sessionId/map", async (req, res): Promise<void> => {
  const params = GetMapParams.safeParse(req.params);
  const query = GetMapQueryParams.safeParse(req.query);
  if (!params.success || !query.success) { res.status(400).json({ error: "Parâmetros inválidos" }); return; }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  const isMaster = query.data.token === session.masterToken;
  const [map] = await db.select().from(mapsTable).where(eq(mapsTable.sessionId, params.data.sessionId));

  if (!map) {
    res.json({ sessionId: params.data.sessionId, imageUrl: null, pins: [] });
    return;
  }

  res.json({
    sessionId: map.sessionId,
    imageUrl: map.imageUrl,
    pins: map.pins,
  });
});

router.put("/sessions/:sessionId/map", async (req, res): Promise<void> => {
  const params = UpdateMapParams.safeParse(req.params);
  const parsed = UpdateMapBody.safeParse(req.body);
  if (!params.success || !parsed.success) { res.status(400).json({ error: "Dados inválidos" }); return; }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  if (parsed.data.token !== session.masterToken) {
    res.status(403).json({ error: "Apenas o mestre pode editar o mapa" });
    return;
  }

  const [existing] = await db.select().from(mapsTable).where(eq(mapsTable.sessionId, params.data.sessionId));

  let map;
  if (existing) {
    const [updated] = await db.update(mapsTable)
      .set({ imageUrl: parsed.data.imageUrl ?? null, pins: parsed.data.pins ?? [] })
      .where(eq(mapsTable.sessionId, params.data.sessionId))
      .returning();
    map = updated;
  } else {
    const [created] = await db.insert(mapsTable)
      .values({ sessionId: params.data.sessionId, imageUrl: parsed.data.imageUrl ?? null, pins: parsed.data.pins ?? [] })
      .returning();
    map = created;
  }

  res.json({ sessionId: map.sessionId, imageUrl: map.imageUrl, pins: map.pins });
});

export default router;
