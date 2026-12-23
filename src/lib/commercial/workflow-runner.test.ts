import { describe, expect, it } from "vitest";
import { createWorkflowTask, workflowTaskId } from "./workflow-runner";
import type { WorkflowMatch } from "./engine";

describe("workflow task idempotency", () => {
  it("uses a stable valid UUID and distinct workflow/owner/subject keys", () => {
    const id = workflowTaskId("user", "workflow", "subject");
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(workflowTaskId("user", "workflow", "subject")).toBe(id);
    expect(workflowTaskId("other", "workflow", "subject")).not.toBe(id);
    expect(workflowTaskId("user", "other", "subject")).not.toBe(id);
    expect(workflowTaskId("user", "workflow", "other")).not.toBe(id);
  });

  it("reuses the committed task after a crash or duplicate reservation", async () => {
    const tasks = new Map<string, { id: string; user_id: string }>();
    const client = {
      from() {
        const filters: Record<string, unknown> = {};
        return {
          insert(row: { id: string; user_id: string }) {
            return { select: () => ({ single: async () => {
              if (tasks.has(row.id)) return { data: null, error: { code: "23505", message: "duplicate" } };
              tasks.set(row.id, row);
              return { data: row, error: null };
            } }) };
          },
          select() { return this; },
          eq(key: string, value: unknown) { filters[key] = value; return this; },
          async maybeSingle() {
            const row = tasks.get(String(filters.id));
            return { data: row?.user_id === filters.user_id ? row : null, error: null };
          },
        };
      },
    };
    const match: WorkflowMatch = {
      subjectType: "action_item", subjectId: "subject", dedupeKey: "subject",
      title: "Follow up", detail: "Overdue", dealId: null, companyId: null,
    };
    const a = await createWorkflowTask(client, "user", "followup_overdue", match, "2026-12-23", "workflow");
    const b = await createWorkflowTask(client, "user", "followup_overdue", match, "2026-12-24", "workflow");
    expect(a).toBeTruthy();
    expect(a).toBe(b);
    expect(tasks.size).toBe(1);
  });
});
