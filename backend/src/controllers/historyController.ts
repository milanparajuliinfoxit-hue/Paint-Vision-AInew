import type { Request, Response } from "express";
import type { HistoryService } from "../services/history/historyService.js";

export function createHistoryController(history: HistoryService) {
  return {
    async listByProject(req: Request, res: Response) {
      const data = await history.listByProject(Number(req.params.id));
      res.json({ data });
    },

    async append(req: Request, res: Response) {
      const data = await history.record(Number(req.params.id), req.body.actionType, req.body.payload);
      res.status(201).json({ data });
    },
  };
}
