import { Router, type IRouter } from "express";

const router: IRouter = Router();

// Proxy Pollinations.ai — fetches and returns the actual image bytes
// so the client never needs to hit the external service directly (avoids CORS/timeout issues)
router.get("/generate-image", async (req, res): Promise<void> => {
  const { prompt, width = "512", height = "512", seed } = req.query as Record<string, string>;
  if (!prompt) {
    res.status(400).json({ error: "prompt é obrigatório" });
    return;
  }

  const seedParam = seed ? `&seed=${seed}` : `&seed=${Math.floor(Math.random() * 999999)}`;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&nologo=true&model=flux${seedParam}`;

  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "RPG-Sistema/1.0" },
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      res.status(502).json({ error: `Serviço de imagem retornou ${response.status}` });
      return;
    }

    const buffer = await response.arrayBuffer();
    const contentType = response.headers.get("content-type") ?? "image/jpeg";

    // Convert to base64 data URL so the client can use it directly
    // without hitting any external URL (avoids CORS in img tags)
    const base64 = Buffer.from(buffer).toString("base64");
    const dataUrl = `data:${contentType};base64,${base64}`;

    res.json({ url: dataUrl });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro desconhecido";
    res.status(502).json({ error: `Falha ao gerar imagem: ${message}` });
  }
});

export default router;
