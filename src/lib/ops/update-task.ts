import { z } from "zod";
import { TaskPatch, loadWorkspace, updateTask } from "../repo";
import { defineOp, WRITE } from "./define";
import { taskRow, impact } from "./views";

export const updateTaskOp = defineOp({
  name: "update_task",
  title: "Update task",
  description:
    "Change any task field — status, priority, estimate (or pert), deadline, not_before, depends_on, order, tags, prs, description, milestone (moves it: the code changes) — or append a note. Nullable fields accept null to clear them. Set `prs` right after opening a pull request, with its URL or owner/repo#N (stored as owner/repo#N); it replaces the list ([] clears it). The PR's repo must be linked to the task's project (update_project repos). Returns the task's new slot and the effect on the schedule.",
  input: TaskPatch.extend({ id: z.string().describe("Task code, e.g. PMA-M1-T3 (or its id).") }),
  annotations: { ...WRITE, idempotentHint: true },
  handler: async ({ id, ...patch }) => {
    const task = await updateTask(id, patch);
    const ws = await loadWorkspace();
    const { plan, summary } = impact(ws, [task.id]);
    return { task: taskRow(task, ws, plan), schedule: summary };
  },
});
