import { z } from "zod";
import { scheduleFor } from "../planning";
import { loadWorkspace, resolve } from "../repo";
import { TaskStatus } from "../types";
import { defineOp, READ } from "./define";
import { taskRow } from "./views";

export const listTasksOp = defineOp({
  name: "list_tasks",
  title: "List tasks",
  description: "List tasks with their scheduled slot. Done and cancelled tasks are hidden unless include_closed is true.",
  input: z.object({
    status: z.array(TaskStatus).optional(),
    project: z.string().optional().describe("Project code (e.g. PMA): tasks of all its milestones."),
    milestone: z.string().optional().describe("Milestone code, e.g. PMA-M2."),
    tag: z.string().optional(),
    unestimated: z.boolean().optional().describe("Only tasks without an estimate."),
    include_closed: z.boolean().optional(),
  }),
  annotations: READ,
  handler: async (args) => {
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    const milestone = args.milestone ? resolve("milestone", ws.milestones, args.milestone).id : undefined;
    const project = args.project ? resolve("project", ws.projects, args.project).id : undefined;
    const inProject = new Set(ws.milestones.filter((m) => m.project === project).map((m) => m.id));
    const tasks = ws.tasks.filter(
      (t) =>
        (args.status
          ? args.status.includes(t.status)
          : args.include_closed || (t.status !== "done" && t.status !== "cancelled")) &&
        (!milestone || t.milestone === milestone) &&
        (!project || inProject.has(t.milestone)) &&
        (!args.tag || t.tags.includes(args.tag)) &&
        (!args.unestimated || t.estimate === undefined),
    );
    return tasks.map((t) => taskRow(t, ws, plan));
  },
});
