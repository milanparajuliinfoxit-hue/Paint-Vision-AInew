import type { Request, Response } from "express";
import type { IntentParserService } from "../services/ai/intentParserService.js";

export function createIntentController(intentParser: IntentParserService) {
  return {
    async parse(req: Request, res: Response) {
      const result = await intentParser.parseIntent(req.body.text);
      res.json({ data: result });
    },
  };
}
