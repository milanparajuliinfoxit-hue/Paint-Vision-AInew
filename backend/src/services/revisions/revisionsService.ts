import { AppError } from "../../utils/AppError.js";
import type { RevisionsRepository } from "../../repositories/revisionsRepository.js";

export class RevisionsService {
  constructor(private readonly revisions: RevisionsRepository) {}

  listByProject(projectId: number) {
    return this.revisions.listByProject(projectId);
  }

  async getOrThrow(id: number) {
    const revision = await this.revisions.findById(id);
    if (!revision) throw AppError.notFound("Revision", id);
    return revision;
  }

  async getWithSurfaceColors(id: number) {
    const revision = await this.getOrThrow(id);
    const surfaceColors = await this.revisions.getSurfaceColors(id);
    return { ...revision, surfaceColors };
  }
}
