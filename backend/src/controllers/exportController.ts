import type { Request, Response } from "express";
import type { ExportService } from "../services/export/exportService.js";

export function createExportController(exportService: ExportService) {
  return {
    async exportRevision(req: Request, res: Response) {
      const format = req.body.format === "jpg" ? "jpg" : "png";
      const buffer = await exportService.exportRevision(Number(req.body.revisionId), format);
      res.setHeader("Content-Type", format === "jpg" ? "image/jpeg" : "image/png");
      res.send(buffer);
    },
  };
}
