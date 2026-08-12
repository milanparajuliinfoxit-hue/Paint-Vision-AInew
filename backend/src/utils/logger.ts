import pino from "pino";

/**
 * Central logger. Never pass API keys, full image payloads, or raw user
 * upload bytes to this logger (Section 44) - log identifiers and metadata only.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "*.apiKey",
      "*.GEMINI_API_KEY",
      "*.OPENAI_API_KEY",
      "*.imageBase64",
      "*.imageBytes",
    ],
    censor: "[redacted]",
  },
});
