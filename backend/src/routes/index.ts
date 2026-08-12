import { Router } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import type { AppContext } from "../context.js";
import { PaintsRepository } from "../repositories/paintsRepository.js";
import { ProjectsRepository } from "../repositories/projectsRepository.js";
import { AssetsRepository } from "../repositories/assetsRepository.js";
import { RevisionsRepository } from "../repositories/revisionsRepository.js";
import { LayersRepository } from "../repositories/layersRepository.js";
import { HistoryRepository } from "../repositories/historyRepository.js";
import { AiTasksRepository } from "../repositories/aiTasksRepository.js";

import { CatalogService } from "../services/catalog/catalogService.js";
import { ProjectsService } from "../services/projects/projectsService.js";
import { ImagesService } from "../services/images/imagesService.js";
import { RevisionsService } from "../services/revisions/revisionsService.js";
import { HistoryService } from "../services/history/historyService.js";
import { LayersService } from "../services/layers/layersService.js";
import { ExportService } from "../services/export/exportService.js";
import { AiTaskService } from "../services/ai/aiTaskService.js";

import { createPaintsController } from "../controllers/paintsController.js";
import { createProjectsController } from "../controllers/projectsController.js";
import { createAssetsController } from "../controllers/assetsController.js";
import { createRevisionsController } from "../controllers/revisionsController.js";
import { createLayersController } from "../controllers/layersController.js";
import { createHistoryController } from "../controllers/historyController.js";
import { createExportController } from "../controllers/exportController.js";
import { createAiTasksController } from "../controllers/aiTasksController.js";
import { createMasksController } from "../controllers/masksController.js";
import { createIntentController } from "../controllers/intentController.js";
import { IntentParserService } from "../services/ai/intentParserService.js";
import { createOllamaClient } from "../ai/providers/local/ollamaClient.js";

import { asyncHandler } from "../middleware/asyncHandler.js";
import { validate } from "../middleware/validate.js";
import * as schemas from "./schemas.js";

export function buildRouter(ctx: AppContext): Router {
  const router = Router();

  const paintsRepo = new PaintsRepository(ctx.db);
  const projectsRepo = new ProjectsRepository(ctx.db);
  const assetsRepo = new AssetsRepository(ctx.db);
  const revisionsRepo = new RevisionsRepository(ctx.db);
  const layersRepo = new LayersRepository(ctx.db);
  const historyRepo = new HistoryRepository(ctx.db);
  const aiTasksRepo = new AiTasksRepository(ctx.db);

  const catalog = new CatalogService(paintsRepo);
  const projects = new ProjectsService(projectsRepo);
  const images = new ImagesService(ctx.env, ctx.storage, assetsRepo, revisionsRepo, projects);
  const revisions = new RevisionsService(revisionsRepo);
  const history = new HistoryService(historyRepo);
  const layers = new LayersService(layersRepo, catalog, history);
  const exportService = new ExportService(ctx.storage, assetsRepo, revisionsRepo, layersRepo, paintsRepo);
  const aiTasks = new AiTaskService(ctx.env, aiTasksRepo, revisionsRepo, catalog);
  // Kimi K2 intent parsing is independent of AI_PROVIDER - it's a standalone
  // convenience feature (free text -> structured task) available regardless
  // of whether generation itself runs on Gemini or the local diffusion service.
  const intentParser = new IntentParserService(
    createOllamaClient(ctx.env.OLLAMA_BASE_URL),
    ctx.env.OLLAMA_TEXT_MODEL,
    paintsRepo
  );

  const paintsController = createPaintsController(catalog);
  const projectsController = createProjectsController(projects);
  const assetsController = createAssetsController(images);
  const revisionsController = createRevisionsController(revisions);
  const layersController = createLayersController(layers);
  const historyController = createHistoryController(history);
  const exportController = createExportController(exportService);
  const aiTasksController = createAiTasksController(aiTasks);
  const masksController = createMasksController(ctx.storage);
  const intentController = createIntentController(intentParser);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: ctx.env.MAX_UPLOAD_BYTES },
  });

  // AI task creation is the expensive path (Section 43) - rate-limit at the
  // transport layer in addition to the per-project business rule in AiTaskService.
  const aiTaskRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Paints (catalog)
  router.get("/paints/search", validate({ query: schemas.searchQuerySchema }), asyncHandler(paintsController.search));
  router.get("/paints/:id", validate({ params: schemas.idParam }), asyncHandler(paintsController.getById));
  router.get("/paints", asyncHandler(paintsController.list));

  // Projects
  router.post("/projects", validate({ body: schemas.createProjectSchema }), asyncHandler(projectsController.create));
  router.get("/projects", asyncHandler(projectsController.list));
  router.get("/projects/:id", validate({ params: schemas.idParam }), asyncHandler(projectsController.getById));
  router.patch(
    "/projects/:id",
    validate({ params: schemas.idParam, body: schemas.updateProjectSchema }),
    asyncHandler(projectsController.update)
  );
  router.delete("/projects/:id", validate({ params: schemas.idParam }), asyncHandler(projectsController.remove));

  // Assets
  router.post(
    "/projects/:id/assets",
    validate({ params: schemas.idParam }),
    upload.single("image"),
    asyncHandler(assetsController.upload)
  );
  router.get("/projects/:id/assets", validate({ params: schemas.idParam }), asyncHandler(assetsController.list));

  // Revisions
  router.get("/projects/:id/revisions", validate({ params: schemas.idParam }), asyncHandler(revisionsController.listByProject));
  router.get(
    "/projects/:id/revisions/:revisionId",
    validate({ params: schemas.revisionIdParams }),
    asyncHandler(revisionsController.getById)
  );

  // AI tasks
  router.post(
    "/projects/:id/ai/tasks",
    aiTaskRateLimiter,
    validate({ params: schemas.idParam, body: schemas.createAiTaskSchema }),
    asyncHandler(aiTasksController.create)
  );
  router.get(
    "/projects/:id/ai/tasks/:taskId",
    validate({ params: schemas.taskIdParams }),
    asyncHandler(aiTasksController.getById)
  );
  router.get("/projects/:id/ai/tasks", validate({ params: schemas.idParam }), asyncHandler(aiTasksController.listByProject));
  router.post(
    "/projects/:id/ai/parse-intent",
    validate({ params: schemas.idParam, body: schemas.parseIntentSchema }),
    asyncHandler(intentController.parse)
  );

  // Masks
  router.post(
    "/projects/:id/masks",
    validate({ params: schemas.idParam }),
    upload.single("mask"),
    asyncHandler(masksController.upload)
  );

  // Layers
  router.get("/projects/:id/layers", validate({ params: schemas.idParam }), asyncHandler(layersController.listByProject));
  router.post(
    "/projects/:id/layers",
    validate({ params: schemas.idParam, body: schemas.createLayerSchema }),
    asyncHandler(layersController.create)
  );
  router.patch(
    "/projects/:id/layers/:layerId",
    validate({ params: schemas.layerIdParams, body: schemas.updateLayerSchema }),
    asyncHandler(layersController.update)
  );
  router.delete(
    "/projects/:id/layers/:layerId",
    validate({ params: schemas.layerIdParams, body: schemas.deleteLayerSchema }),
    asyncHandler(layersController.remove)
  );

  // History
  router.get("/projects/:id/history", validate({ params: schemas.idParam }), asyncHandler(historyController.listByProject));
  router.post(
    "/projects/:id/history",
    validate({ params: schemas.idParam, body: schemas.historyAppendSchema }),
    asyncHandler(historyController.append)
  );

  // Export
  router.post(
    "/projects/:id/export",
    validate({ params: schemas.idParam, body: schemas.exportSchema }),
    asyncHandler(exportController.exportRevision)
  );

  return router;
}
