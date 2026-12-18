import { decisionSubject, type ComponentRule } from "../graph/components.js";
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

/** A decision as an agent gives it, before its components are worked out. */
export interface DecisionInput {
  title: string;
  rationale: string;
  files?: string[];
  component?: string;
}

/**
 * The application/use-case layer. This is what the MCP server (and,
 * later, the web dashboard API) calls — it never talks to the database
 * or the projector directly. Keeping this layer free of any MCP- or
 * Postgres-specific types is what lets both of those be swapped out
 * independently (Single Responsibility + Dependency Inversion).
 */
export class MemoryService {
  constructor(
    private readonly repo: EventRepository,
    private readonly componentRules: ComponentRule[] = []
  ) {}

  async recordDecision(
    projectId: string,
    { title, rationale, files, component }: DecisionInput,
    source: Provenance
  ): Promise<MemoryEvent<DecisionRecordedPayload>> {
    // Stored now, not worked out on reading, so a later change to the config
    // never changes what an old event says. Throws before anything is written.
    const payload = { title, rationale, ...decisionSubject({ files, component }, this.componentRules) };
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
