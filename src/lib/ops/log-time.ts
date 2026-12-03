import { z } from "zod";
import { loadWorkspace, logTime } from "../repo";
import { defineOp, WRITE } from "./define";
import { taskRow, impact } from "./views";

export const logTimeOp = defineOp({
  name: "log_time",
  title: "Log time",
  description:
    "Add hours worked on a task (moves it to in_progress). Set done=true to complete it. Logged time drives estimate calibration.",
  input: z.object({
    id: z.string().describe("Task code, e.g. PMA-M1-T3 (or its id)."),
    hours: z.number().positive(),
    note: z.string().optional(),
    done: z.boolean().optional(),
  }),
  annotations: WRITE,
  handler: async ({ id, hours, note, done }) => {
    const task = await logTime(id, hours, note, done);
    const ws = await loadWorkspace();
    const { plan, summary } = impact(ws, [task.id]);
    return { task: taskRow(task, ws, plan), schedule: summary };
  },
});
