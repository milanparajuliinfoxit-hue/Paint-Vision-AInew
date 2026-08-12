import type { HistoryRepository } from "../../repositories/historyRepository.js";

export class HistoryService {
  constructor(private readonly history: HistoryRepository) {}

  record(projectId: number, actionType: string, payload: Record<string, unknown>) {
    return this.history.append(projectId, actionType, payload);
  }

  listByProject(projectId: number) {
    return this.history.listByProject(projectId);
  }
}
