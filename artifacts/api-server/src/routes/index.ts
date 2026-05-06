import { Router, type IRouter } from "express";
import healthRouter from "./health";
import sessionsRouter from "./sessions";
import charactersRouter from "./characters";
import npcsRouter from "./npcs";
import mapRouter from "./map";
import imageRouter from "./image";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sessionsRouter);
router.use(charactersRouter);
router.use(npcsRouter);
router.use(mapRouter);
router.use(imageRouter);

export default router;
