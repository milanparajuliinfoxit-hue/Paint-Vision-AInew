import { getAppContext } from "./context.js";
import { createApp } from "./app.js";
import { logger } from "./utils/logger.js";
import { PaintsRepository } from "./repositories/paintsRepository.js";
import { AssetsRepository } from "./repositories/assetsRepository.js";
import { RevisionsRepository } from "./repositories/revisionsRepository.js";
import { AiTasksRepository } from "./repositories/aiTasksRepository.js";
import { CatalogService } from "./services/catalog/catalogService.js";
import { createGeminiProvider } from "./ai/providers/gemini/geminiProvider.js";
import { createLocalProvider } from "./ai/providers/local/localProvider.js";
import type { AiProvider } from "./ai/providers/provider.js";
import { startAiWorkerLoop } from "./services/ai/aiWorker.js";

const ctx = getAppContext();
const app = createApp(ctx);

const server = app.listen(ctx.env.PORT, () => {
  logger.info(`Paint AI Studio backend listening on port ${ctx.env.PORT}`);
});

let stopWorker: (() => void) | null = null;

/**
 * Provider selection (AI_PROVIDER=gemini|local). This is the ONLY place that
 * decides which AiProvider implementation the worker uses - everything
 * downstream (aiTaskService, aiWorker, routes, the frontend) only ever sees
 * the AiProvider interface (ARCHITECTURE.md).
 */
function resolveProvider(): AiProvider | null {
  if (ctx.env.AI_PROVIDER === "local") {
    logger.info(
      `AI worker starting with the LOCAL provider (Ollama at ${ctx.env.OLLAMA_BASE_URL}, ` +
        `vision model "${ctx.env.OLLAMA_VISION_MODEL}", image service at ${ctx.env.LOCAL_IMAGE_SERVICE_URL}). ` +
        "See LOCAL_AI_INTEGRATION.md if requests fail - this path has not been exercised against real local models in development."
    );
    return createLocalProvider(ctx.env);
  }

  if (ctx.env.GEMINI_API_KEY) {
    logger.info("AI worker starting with the GEMINI provider.");
    return createGeminiProvider(ctx.env);
  }

  return null;
}

const provider = resolveProvider();

if (provider) {
  stopWorker = startAiWorkerLoop(
    {
      aiTasks: new AiTasksRepository(ctx.db),
      revisions: new RevisionsRepository(ctx.db),
      assets: new AssetsRepository(ctx.db),
      storage: ctx.storage,
      catalog: new CatalogService(new PaintsRepository(ctx.db)),
      provider,
    },
    ctx.env.AI_WORKER_POLL_INTERVAL_MS
  );
} else {
  logger.warn(
    "No AI provider is configured (AI_PROVIDER=gemini requires GEMINI_API_KEY) - AI tasks will remain " +
      "queued and the worker is not running. Manual editing and every non-AI feature works normally."
  );
}

function shutdown() {
  logger.info("Shutting down...");
  stopWorker?.();
  server.close(() => process.exit(0));
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
