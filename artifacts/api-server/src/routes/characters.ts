import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, sessionsTable, charactersTable } from "@workspace/db";
import {
  ListCharactersParams, ListCharactersQueryParams,
  CreateCharacterParams, CreateCharacterBody,
  GetCharacterParams, GetCharacterQueryParams,
  UpdateCharacterParams, UpdateCharacterBody,
  DeleteCharacterParams, DeleteCharacterBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/sessions/:sessionId/characters", async (req, res): Promise<void> => {
  const params = ListCharactersParams.safeParse(req.params);
  const query = ListCharactersQueryParams.safeParse(req.query);
  if (!params.success || !query.success) {
    res.status(400).json({ error: "Parâmetros inválidos" });
    return;
  }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  const isMaster = query.data.token === session.masterToken;

  const characters = await db.select().from(charactersTable)
    .where(eq(charactersTable.sessionId, params.data.sessionId));

  const result = characters.map(c => ({
    id: c.id,
    sessionId: c.sessionId,
    playerName: c.playerName,
    playerToken: isMaster ? c.playerToken : "",
    name: c.name,
    pinColor: c.pinColor,
    pinImageUrl: c.pinImageUrl,
    sheet: isMaster ? c.sheet : {},
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));

  res.json(result);
});

router.post("/sessions/:sessionId/characters", async (req, res): Promise<void> => {
  const params = CreateCharacterParams.safeParse(req.params);
  const parsed = CreateCharacterBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos" });
    return;
  }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  const [character] = await db.insert(charactersTable).values({
    sessionId: params.data.sessionId,
    playerName: parsed.data.playerName,
    playerToken: parsed.data.token,
    name: parsed.data.name,
    pinColor: parsed.data.pinColor ?? null,
    pinImageUrl: parsed.data.pinImageUrl ?? null,
    sheet: parsed.data.sheet ?? defaultSheet(parsed.data.name),
  }).returning();

  res.status(201).json(formatCharacter(character));
});

router.get("/sessions/:sessionId/characters/:characterId", async (req, res): Promise<void> => {
  const params = GetCharacterParams.safeParse(req.params);
  const query = GetCharacterQueryParams.safeParse(req.query);
  if (!params.success || !query.success) {
    res.status(400).json({ error: "Parâmetros inválidos" });
    return;
  }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  const [character] = await db.select().from(charactersTable)
    .where(and(eq(charactersTable.id, params.data.characterId), eq(charactersTable.sessionId, params.data.sessionId)));

  if (!character) { res.status(404).json({ error: "Personagem não encontrado" }); return; }

  const isMaster = query.data.token === session.masterToken;
  const isOwner = query.data.token === character.playerToken;

  if (!isMaster && !isOwner) {
    res.status(403).json({ error: "Senha incorreta" });
    return;
  }

  res.json(formatCharacter(character));
});

router.put("/sessions/:sessionId/characters/:characterId", async (req, res): Promise<void> => {
  const params = UpdateCharacterParams.safeParse(req.params);
  const parsed = UpdateCharacterBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos" });
    return;
  }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  const [character] = await db.select().from(charactersTable)
    .where(and(eq(charactersTable.id, params.data.characterId), eq(charactersTable.sessionId, params.data.sessionId)));

  if (!character) { res.status(404).json({ error: "Personagem não encontrado" }); return; }

  const isMaster = parsed.data.token === session.masterToken;
  const isOwner = parsed.data.token === character.playerToken;

  if (!isMaster && !isOwner) {
    res.status(403).json({ error: "Sem permissão" });
    return;
  }

  const updates: Record<string, unknown> = { sheet: parsed.data.sheet };
  if (parsed.data.name) updates.name = parsed.data.name;
  if (parsed.data.pinColor !== undefined) updates.pinColor = parsed.data.pinColor;
  if (parsed.data.pinImageUrl !== undefined) updates.pinImageUrl = parsed.data.pinImageUrl;

  const [updated] = await db.update(charactersTable).set(updates)
    .where(eq(charactersTable.id, params.data.characterId)).returning();

  res.json(formatCharacter(updated));
});

router.delete("/sessions/:sessionId/characters/:characterId", async (req, res): Promise<void> => {
  const params = DeleteCharacterParams.safeParse(req.params);
  const parsed = DeleteCharacterBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos" });
    return;
  }

  const [session] = await db.select().from(sessionsTable).where(eq(sessionsTable.id, params.data.sessionId));
  if (!session) { res.status(404).json({ error: "Campanha não encontrada" }); return; }

  if (parsed.data.token !== session.masterToken) {
    res.status(403).json({ error: "Apenas o mestre pode deletar personagens" });
    return;
  }

  await db.delete(charactersTable)
    .where(and(eq(charactersTable.id, params.data.characterId), eq(charactersTable.sessionId, params.data.sessionId)));

  res.sendStatus(204);
});

function formatCharacter(c: typeof charactersTable.$inferSelect) {
  return {
    id: c.id,
    sessionId: c.sessionId,
    playerName: c.playerName,
    playerToken: c.playerToken,
    name: c.name,
    pinColor: c.pinColor,
    pinImageUrl: c.pinImageUrl,
    sheet: c.sheet,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function defaultSheet(name: string) {
  return {
    pages: [
      {
        id: "principal",
        title: "Principal",
        type: "principal",
        fields: {
          nome: name,
          idade: "",
          nascimento: "",
          arma: "",
          forca: 10,
          resistencia: 10,
          destreza: 10,
          inteligencia: 10,
          carisma: 10,
        },
      },
      {
        id: "habilidades",
        title: "Habilidades",
        type: "habilidades",
        items: [],
      },
      {
        id: "lore",
        title: "Lore",
        type: "lore",
        fields: {
          contextoDeMundo: "",
          historia: "",
        },
      },
    ],
  };
}

export default router;
