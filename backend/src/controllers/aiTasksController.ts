import type { Request, Response } from "express";
import type { AiTaskService } from "../services/ai/aiTaskService.js";

export function createAiTasksController(aiTasks: AiTaskService) {
  return {
    async create(req: Request, res: Response) {
      const task = await aiTasks.enqueue(Number(req.params.id), req.body);
      res.status(202).json({ data: { taskId: task.id, status: task.status } });
    },

    async getById(req: Request, res: Response) {
      const task = await aiTasks.getOrThrow(req.params.taskId);
      res.json({ data: task });
    },

    async listByProject(req: Request, res: Response) {
      const data = await aiTasks.listByProject(Number(req.params.id));
      res.json({ data });
    },
  };
}
