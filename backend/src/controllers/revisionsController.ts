import type { Request, Response } from "express";
import type { RevisionsService } from "../services/revisions/revisionsService.js";

export function createRevisionsController(revisions: RevisionsService) {
  return {
    async listByProject(req: Request, res: Response) {
      const data = await revisions.listByProject(Number(req.params.id));
      res.json({ data });
    },

    async getById(req: Request, res: Response) {
      const data = await revisions.getWithSurfaceColors(Number(req.params.revisionId));
      res.json({ data });
    },
  };
}
