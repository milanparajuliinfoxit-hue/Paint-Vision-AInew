import type { Request, Response } from "express";
import type { CatalogService } from "../services/catalog/catalogService.js";

export function createPaintsController(catalog: CatalogService) {
  return {
    async list(req: Request, res: Response) {
      const productLine = typeof req.query.productLine === "string" ? req.query.productLine : undefined;
      const paints = await catalog.list(productLine);
      res.json({ data: paints });
    },

    async search(req: Request, res: Response) {
      const term = typeof req.query.q === "string" ? req.query.q : "";
      const paints = await catalog.search(term);
      res.json({ data: paints });
    },

    async getById(req: Request, res: Response) {
      const paint = await catalog.getById(Number(req.params.id));
      res.json({ data: paint });
    },
  };
}
