import { AppError } from "../../utils/AppError.js";
import type { CreateLayerInput, LayersRepository } from "../../repositories/layersRepository.js";
import type { CatalogService } from "../catalog/catalogService.js";
import type { HistoryService } from "../history/historyService.js";

export class LayersService {
  constructor(
    private readonly layers: LayersRepository,
    private readonly catalog: CatalogService,
    private readonly history: HistoryService
  ) {}

  listByProject(projectId: number) {
    return this.layers.listByProject(projectId);
  }

  async create(projectId: number, input: Omit<CreateLayerInput, "project_id">) {
    if (input.paint_id !== null) {
      await this.catalog.getById(input.paint_id);
    }
    const layer = await this.layers.create({ ...input, project_id: projectId });
    await this.history.record(projectId, "layer-create", { layerId: layer.id, layer });
    return layer;
  }

  async recolor(projectId: number, layerId: number, paintId: number) {
    const layer = await this.getOwnedLayer(projectId, layerId);
    if (layer.locked) throw AppError.conflict("Layer is locked");

    const paint = await this.catalog.getById(paintId);
    const previousPaintId = layer.paint_id;
    const updated = await this.layers.update(layerId, { paint_id: paint.id });

    await this.history.record(projectId, "layer-recolor", {
      layerId,
      fromPaintId: previousPaintId,
      toPaintId: paint.id,
    });

    return updated;
  }

  async setVisibility(projectId: number, layerId: number, visible: boolean) {
    const layer = await this.getOwnedLayer(projectId, layerId);
    const updated = await this.layers.update(layerId, { visible });
    await this.history.record(projectId, "layer-visibility", {
      layerId,
      from: layer.visible,
      to: visible,
    });
    return updated;
  }

  async setMask(projectId: number, layerId: number, maskPath: string | null) {
    const layer = await this.getOwnedLayer(projectId, layerId);
    if (layer.locked) throw AppError.conflict("Layer is locked");
    const updated = await this.layers.update(layerId, { mask_path: maskPath });
    await this.history.record(projectId, "mask-edit", { layerId, maskPath });
    return updated;
  }

  async delete(projectId: number, layerId: number) {
    await this.getOwnedLayer(projectId, layerId);
    await this.layers.delete(layerId);
    await this.history.record(projectId, "layer-delete", { layerId });
  }

  private async getOwnedLayer(projectId: number, layerId: number) {
    const layer = await this.layers.findById(layerId);
    if (!layer || layer.project_id !== projectId) {
      throw AppError.notFound("Layer", layerId);
    }
    return layer;
  }
}
