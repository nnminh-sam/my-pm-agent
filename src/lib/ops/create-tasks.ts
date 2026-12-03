import { z } from "zod";
import { NewTask, createTasks, loadWorkspace } from "../repo";
import { defineOp, WRITE } from "./define";
import { taskRow, impact } from "./views";

export const createTasksOp = defineOp({
  name: "create_tasks",
  title: "Create tasks",
  description:
    "Create one or more tasks in one call (preferred for breakdowns). Each task goes in a milestone and is numbered within it (PMA-M2-T5). Give each task a `ref` so others in the batch can depend on it. Returns the new codes and the effect on the schedule.",
  input: z.object({ tasks: z.array(NewTask).min(1).max(100) }),
  annotations: WRITE,
  handler: async ({ tasks }) => {
    const created = await createTasks(tasks);
    const ws = await loadWorkspace();
    const { plan, summary } = impact(
      ws,
      created.map((t) => t.id),
    );
    return { created: created.map((t) => taskRow(t, ws, plan)), schedule: summary };
  },
});
