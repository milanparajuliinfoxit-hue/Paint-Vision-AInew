import sharp from "sharp";
import { AppError } from "../../utils/AppError.js";
import type { StorageService } from "../../storage/storageService.js";
import type { AssetsRepository } from "../../repositories/assetsRepository.js";
import type { RevisionsRepository } from "../../repositories/revisionsRepository.js";
import type { LayersRepository } from "../../repositories/layersRepository.js";
import type { PaintsRepository } from "../../repositories/paintsRepository.js";
import { composeLayers } from "../render/deterministicRenderer.js";

export type ExportFormat = "png" | "jpg";

export class ExportService {
  constructor(
    private readonly storage: StorageService,
    private readonly assets: AssetsRepository,
    private readonly revisions: RevisionsRepository,
    private readonly layers: LayersRepository,
    private readonly paints: PaintsRepository
  ) {}

  /**
   * Exports the CURRENT EDITABLE STATE (Section 41) - base asset plus every
   * visible layer's mask/color/opacity composited deterministically - never
   * a stale AI-generated flat image.
   */
  async exportRevision(revisionId: number, format: ExportFormat): Promise<Buffer> {
    const revision = await this.revisions.findById(revisionId);
    if (!revision) throw AppError.notFound("Revision", revisionId);

    const asset = await this.assets.findById(revision.asset_id);
    if (!asset) throw AppError.notFound("Asset", revision.asset_id);

    const baseImage = revision.result_path
      ? await this.storage.read(revision.result_path)
      : await this.storage.read(asset.original_path);

    const layers = await this.layers.listByRevision(revisionId);
    const paintIds = layers.filter((l) => l.paint_id !== null).map((l) => l.paint_id as number);
    const paints = await this.paints.findByIds(paintIds);
    const paintById = new Map(paints.map((p) => [p.id, p]));

    const composited = await composeLayers({
      baseImage,
      layers: await Promise.all(
        layers.map(async (layer) => ({
          maskImage: layer.mask_path ? await this.storage.read(layer.mask_path) : null,
          color: layer.paint_id
            ? {
                r: paintById.get(layer.paint_id)?.r_value ?? 0,
                g: paintById.get(layer.paint_id)?.g_value ?? 0,
                b: paintById.get(layer.paint_id)?.b_value ?? 0,
              }
            : { r: 0, g: 0, b: 0 },
          opacity: layer.opacity,
          visible: layer.visible,
        }))
      ),
    });

    const image = sharp(composited);
    return format === "jpg" ? image.jpeg({ quality: 92 }).toBuffer() : image.png().toBuffer();
  }
}
