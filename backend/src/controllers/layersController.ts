import type { Request, Response } from "express";
import type { LayersService } from "../services/layers/layersService.js";

export function createLayersController(layers: LayersService) {
  return {
    async listByProject(req: Request, res: Response) {
      const data = await layers.listByProject(Number(req.params.id));
      res.json({ data });
    },

    async create(req: Request, res: Response) {
      const data = await layers.create(Number(req.params.id), req.body);
      res.status(201).json({ data });
    },

    async update(req: Request, res: Response) {
      const projectId = Number(req.body.projectId);
      const layerId = Number(req.params.layerId);
      const { paint_id, visible, mask_path } = req.body;

      let data;
      if (paint_id !== undefined) {
        data = await layers.recolor(projectId, layerId, paint_id);
      }
      if (visible !== undefined) {
        data = await layers.setVisibility(projectId, layerId, visible);
      }
      if (mask_path !== undefined) {
        data = await layers.setMask(projectId, layerId, mask_path);
      }
      res.json({ data });
    },

    async remove(req: Request, res: Response) {
      await layers.delete(Number(req.body.projectId), Number(req.params.layerId));
      res.status(204).send();
    },
  };
}
