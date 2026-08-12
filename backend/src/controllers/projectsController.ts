import type { Request, Response } from "express";
import type { ProjectsService } from "../services/projects/projectsService.js";

export function createProjectsController(projects: ProjectsService) {
  return {
    async create(req: Request, res: Response) {
      const project = await projects.create(req.body.name);
      res.status(201).json({ data: project });
    },

    async list(_req: Request, res: Response) {
      const data = await projects.list();
      res.json({ data });
    },

    async getById(req: Request, res: Response) {
      const project = await projects.getOrThrow(Number(req.params.id));
      res.json({ data: project });
    },

    async update(req: Request, res: Response) {
      const project = await projects.update(Number(req.params.id), req.body);
      res.json({ data: project });
    },

    async remove(req: Request, res: Response) {
      await projects.delete(Number(req.params.id));
      res.status(204).send();
    },
  };
}
