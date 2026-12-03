import { z } from "zod";
import { loadWorkspace, reorderTasks } from "../repo";
import { defineOp, WRITE } from "./define";
import { taskRow, impact } from "./views";

export const reorderTasksOp = defineOp({
  name: "reorder_tasks",
  title: "Reorder tasks",
  description:
    "Set the manual order of tasks (first = do first). Order breaks ties within the same priority; to move a task ahead of higher-priority work, change its priority or add a dependency instead.",
  input: z.object({ ids: z.array(z.string()).min(1).describe("Task codes (or ids), first = do first.") }),
  annotations: { ...WRITE, idempotentHint: true },
  handler: async ({ ids }) => {
    const tasks = await reorderTasks(ids);
    const ws = await loadWorkspace();
    const { plan, summary } = impact(
      ws,
      tasks.map((t) => t.id),
    );
    return { tasks: tasks.map((t) => taskRow(t, ws, plan)), schedule: summary };
  },
});
