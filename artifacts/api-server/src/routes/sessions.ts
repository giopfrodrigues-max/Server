import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, sessionsTable, mapsTable } from "@workspace/db";
import { CreateSessionBody, GetSessionParams, JoinSessionParams, JoinSessionBody } from "@workspace/api-zod";

const router: IRouter = Router();

// 8-char alphanumeric code, randomly distributed
function generateCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  return Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

function generateToken(): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

router.post("/sessions", async (req, res): Promise<void> => {
  const parsed = CreateSessionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let code = generateCode();
  for (let i = 0; i < 10; i++) {
    const existing = await db.select().from(sessionsTable).where(eq(sessionsTable.code, code));
    if (existing.length === 0) break;
    code = generateCode();
  }

  const masterToken = generateToken();

  const [session] = await db
    .insert(sessionsTable)
    .values({
      name: parsed.data.name,
      code,
      masterToken,
      masterName: parsed.data.masterName,
      masterPassword: parsed.data.masterPassword ?? null,
    })
    .returning();

  await db.insert(mapsTable).values({ sessionId: session.id, pins: [] });

  res.status(201).json({
    id: session.id,
    name: session.name,
    code: session.code,
    masterToken: session.masterToken,
    createdAt: session.createdAt.toISOString(),
  });
});

router.get("/sessions/:code", async (req, res): Promise<void> => {
  const params = GetSessionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.code, params.data.code));

  if (!session) {
    res.status(404).json({ error: "Campanha não encontrada" });
    return;
  }

  res.json({
    id: session.id,
    name: session.name,
    code: session.code,
    hasPassword: !!session.masterPassword,
    createdAt: session.createdAt.toISOString(),
  });
});

router.post("/sessions/:sessionId/join", async (req, res): Promise<void> => {
  const params = JoinSessionParams.safeParse(req.params);
  const parsed = JoinSessionBody.safeParse(req.body);
  if (!params.success || !parsed.success) {
    res.status(400).json({ error: "Dados inválidos" });
    return;
  }

  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.id, params.data.sessionId));

  if (!session) {
    res.status(404).json({ error: "Campanha não encontrada" });
    return;
  }

  if (session.masterPassword && parsed.data.password !== session.masterPassword) {
    res.status(403).json({ error: "Senha da campanha incorreta" });
    return;
  }

  const playerId = generateToken().substring(0, 12);
  const playerToken = generateToken();

  res.json({
    playerId,
    playerToken,
    playerName: parsed.data.playerName,
    sessionId: session.id,
  });
});

export default router;
