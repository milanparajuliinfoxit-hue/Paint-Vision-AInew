import { getAppContext } from "./context.js";
import { createApp } from "./app.js";
import { logger } from "./utils/logger.js";
import { PaintsRepository } from "./repositories/paintsRepository.js";
import { AssetsRepository } from "./repositories/assetsRepository.js";
import { RevisionsRepository } from "./repositories/revisionsRepository.js";
import { AiTasksRepository } from "./repositories/aiTasksRepository.js";
import { CatalogService } from "./services/catalog/catalogService.js";
import { createGeminiProvider } from "./ai/providers/gemini/geminiProvider.js";
import { createOpenAiProvider } from "./ai/providers/openai/openaiProvider.js";
import { startAiWorkerLoop } from "./services/ai/aiWorker.js";

const ctx = getAppContext();
const app = createApp(ctx);

const server = app.listen(ctx.env.PORT, () => {
  logger.info(`Paint AI Studio backend listening on port ${ctx.env.PORT}`);
});

let stopWorker: (() => void) | null = null;

const providerKey = ctx.env.AI_PROVIDER === "openai" ? ctx.env.OPENAI_API_KEY : ctx.env.GEMINI_API_KEY;

if (providerKey) {
  const provider =
    ctx.env.AI_PROVIDER === "openai" ? createOpenAiProvider(ctx.env) : createGeminiProvider(ctx.env);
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
  logger.info(`AI worker started (${provider.name} provider configured).`);
} else {
  logger.warn(
    `AI_PROVIDER is "${ctx.env.AI_PROVIDER}" but its API key is not set - AI tasks will remain queued ` +
      "and the worker is not running. Manual editing and every non-AI feature works normally."
  );
}

function shutdown() {
  logger.info("Shutting down...");
  stopWorker?.();
  server.close(() => process.exit(0));
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
