import { AppError } from "../../utils/AppError.js";
import type { ProjectsRepository } from "../../repositories/projectsRepository.js";

export class ProjectsService {
  constructor(private readonly projects: ProjectsRepository) {}

  create(name: string) {
    return this.projects.create(name);
  }

  list() {
    return this.projects.list();
  }

  async getOrThrow(id: number) {
    const project = await this.projects.findById(id);
    if (!project) throw AppError.notFound("Project", id);
    return project;
  }

  async update(id: number, patch: { name?: string; status?: "active" | "archived" }) {
    await this.getOrThrow(id);
    const updated = await this.projects.update(id, patch);
    if (!updated) throw AppError.notFound("Project", id);
    return updated;
  }

  async delete(id: number) {
    await this.getOrThrow(id);
    await this.projects.delete(id);
  }
}
