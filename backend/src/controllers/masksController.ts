import type { Request, Response } from "express";
import { AppError } from "../utils/AppError.js";
import type { StorageService } from "../storage/storageService.js";

/**
 * Accepts a greyscale PNG mask painted/refined on the client canvas
 * (Section 11, 26, 27 - manual mask tools are first-class) and stores it
 * under the project's namespace. The returned relative path is then set on
 * a layer via PATCH /api/projects/:id/layers/:layerId.
 */
export function createMasksController(storage: StorageService) {
  return {
    async upload(req: Request, res: Response) {
      const file = req.file;
      if (!file) throw AppError.validation("No mask file was provided (field name: 'mask').");
      if (file.mimetype !== "image/png") {
        throw AppError.validation("Masks must be uploaded as PNG (greyscale alpha mask).");
      }

      const relativePath = await storage.save(`projects/${req.params.id}/masks`, file.buffer, "png");
      res.status(201).json({ data: { maskPath: relativePath, url: storage.absoluteUrl(relativePath) } });
    },
  };
}
