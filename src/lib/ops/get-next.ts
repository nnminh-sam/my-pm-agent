import { z } from "zod";
import { lifecycle } from "../lifecycle";
import { scheduleFor } from "../planning";
import { loadWorkspace, resolve } from "../repo";
import { nowIn } from "../time";
import { defineOp, READ } from "./define";

export const getNextOp = defineOp({
  name: "get_next",
  title: "What's next",
  description:
    "What to do next across all projects: lifecycle warnings (no playbook, no project rules, a newer playbook version), each active milestone's next action ranked by deadline risk, then priority, then later stage first, then deadline, and today's scheduled blocks. Ideas and finished milestones aren't listed.",
  input: z.object({
    project: z.string().optional().describe("Only this project (code, e.g. PMA)."),
    limit: z.number().int().positive().max(50).optional().describe("Most next actions to return (default 10)."),
  }),
  annotations: READ,
  handler: async ({ project, limit = 10 }) => {
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    const result = lifecycle({ ...ws, plan });
    const code = project ? resolve("project", ws.projects, project).code : undefined;
    const mine = <T extends { project: string }>(list: T[]) => (code ? list.filter((x) => x.project === code) : list);
    const projectOf = new Map(ws.milestones.map((m) => [m.id, ws.projects.find((p) => p.id === m.project)?.code]));
    const tasks = new Map(ws.tasks.map((t) => [t.id, t]));
    const now = nowIn(ws.settings.timezone);
    const today = (plan.days.find((d) => d.date === now.date)?.blocks ?? [])
      .map((b) => ({ block: b, task: tasks.get(b.task) }))
      .filter(({ task }) => !code || (task && projectOf.get(task.milestone) === code))
      .map(({ block, task }) => `${block.start}–${block.end} ${task?.code} ${task?.title}`);
    return { warnings: mine(result.warnings), next: mine(result.next).slice(0, limit), today, wip: result.wip };
  },
});
