import { EventRepository } from "./eventRepository.js";
import { projectMemory, renderSummaryAsMarkdown } from "./projector.js";
import type { Provenance } from "./provenance.js";
import {
  BugReportedPayload,
  BugResolvedPayload,
  DecisionRecordedPayload,
  MemoryEvent,
  NoteAddedPayload,
  ProjectMemorySummary,
  TodoAddedPayload,
  TodoCompletedPayload,
} from "./types.js";

/**
 * The application/use-case layer. This is what the MCP server (and,
 * later, the web dashboard API) calls — it never talks to the database
 * or the projector directly. Keeping this layer free of any MCP- or
 * Postgres-specific types is what lets both of those be swapped out
 * independently (Single Responsibility + Dependency Inversion).
 */
export class MemoryService {
  constructor(private readonly repo: EventRepository) {}

  async recordDecision(projectId: string, payload: DecisionRecordedPayload, source: Provenance): Promise<MemoryEvent> {
    await this.repo.ensureProject(projectId);
    return this.repo.append({ projectId, eventType: "decision_recorded", payload, ...source });
  }

  async reportBug(projectId: string, payload: BugReportedPayload, source: Provenance): Promise<MemoryEvent> {
    await this.repo.ensureProject(projectId);
    return this.repo.append({ projectId, eventType: "bug_reported", payload, ...source });
  }

  async resolveBug(projectId: string, payload: BugResolvedPayload, source: Provenance): Promise<MemoryEvent> {
    await this.repo.ensureProject(projectId);
    return this.repo.append({ projectId, eventType: "bug_resolved", payload, ...source });
  }

  async addTodo(projectId: string, payload: TodoAddedPayload, source: Provenance): Promise<MemoryEvent> {
    await this.repo.ensureProject(projectId);
    return this.repo.append({ projectId, eventType: "todo_added", payload, ...source });
  }

  async completeTodo(projectId: string, payload: TodoCompletedPayload, source: Provenance): Promise<MemoryEvent> {
    await this.repo.ensureProject(projectId);
    return this.repo.append({ projectId, eventType: "todo_completed", payload, ...source });
  }

  async addNote(projectId: string, payload: NoteAddedPayload, source: Provenance): Promise<MemoryEvent> {
    await this.repo.ensureProject(projectId);
    return this.repo.append({ projectId, eventType: "note_added", payload, ...source });
  }

  async getProjectMemory(projectId: string): Promise<ProjectMemorySummary> {
    const events = await this.repo.listByProject(projectId);
    return projectMemory(projectId, events);
  }

  async getProjectMemoryAsMarkdown(projectId: string): Promise<string> {
    return renderSummaryAsMarkdown(await this.getProjectMemory(projectId));
  }

  async searchMemory(projectId: string, term: string): Promise<MemoryEvent[]> {
    return this.repo.search(projectId, term);
  }
}
