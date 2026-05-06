import { Router, type IRouter } from "express";

const router: IRouter = Router();

// Proxy Pollinations.ai image generation (free, unlimited, no API key needed)
router.get("/generate-image", async (req, res): Promise<void> => {
  const { prompt, width = "512", height = "512", seed } = req.query as Record<string, string>;
  if (!prompt) {
    res.status(400).json({ error: "prompt é obrigatório" });
    return;
  }

  const encodedPrompt = encodeURIComponent(prompt);
  const seedParam = seed ? `&seed=${seed}` : "";
  const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&nologo=true${seedParam}`;

  res.json({ url });
});

export default router;
