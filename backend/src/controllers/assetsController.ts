import type { Request, Response } from "express";
import { AppError } from "../utils/AppError.js";
import type { ImagesService } from "../services/images/imagesService.js";

export function createAssetsController(images: ImagesService) {
  return {
    async upload(req: Request, res: Response) {
      const file = req.file;
      if (!file) throw AppError.validation("No image file was provided (field name: 'image').");

      const result = await images.uploadAsset(Number(req.params.id), {
        buffer: file.buffer,
        mimetype: file.mimetype,
        size: file.size,
      });
      res.status(201).json({ data: result });
    },

    async list(req: Request, res: Response) {
      const data = await images.listAssets(Number(req.params.id));
      res.json({ data });
    },
  };
}
