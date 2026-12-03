import { lifecycle } from "../lifecycle";
import { milestoneSummary, projectSummary, scheduleFor } from "../planning";
import { loadWorkspace } from "../repo";
import { getRepository } from "../repository";
import { nowIn } from "../time";
import { defineOp, READ, noArgs } from "./define";

export const getOverviewOp = defineOp({
  name: "get_overview",
  title: "Overview",
  description:
    "Start here. Today's date and plan, active projects and milestones with progress and projected finish, deadline risks, the top lifecycle next actions and warnings (get_next has them all), settings and data problems.",
  input: noArgs,
  annotations: READ,
  handler: async () => {
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    const flow = lifecycle({ ...ws, plan });
    const now = nowIn(ws.settings.timezone);
    const tasks = new Map(ws.tasks.map((t) => [t.id, t]));
    const counts: Record<string, number> = {};
    for (const t of ws.tasks) counts[t.status] = (counts[t.status] ?? 0) + 1;
    return {
      now: `${now.date} ${String(Math.floor(now.minutes / 60)).padStart(2, "0")}:${String(now.minutes % 60).padStart(2, "0")}`,
      timezone: ws.settings.timezone,
      storage: getRepository().kind,
      task_counts: counts,
      projects: ws.projects
        .filter((p) => p.status !== "done" && p.status !== "cancelled")
        .map((p) => projectSummary(p, ws, plan)),
      milestones: ws.milestones
        .filter((m) => m.status !== "done" && m.status !== "cancelled")
        .map((m) => milestoneSummary(m, ws, plan)),
      today: (plan.days.find((d) => d.date === now.date)?.blocks ?? []).map(
        (b) => `${b.start}–${b.end} ${tasks.get(b.task)?.code} ${tasks.get(b.task)?.title}`,
      ),
      finish: plan.finish,
      remaining_hours: plan.total_hours,
      at_risk: plan.at_risk,
      lifecycle: { warnings: flow.warnings, next: flow.next.slice(0, 5), wip: flow.wip },
      not_scheduled: plan.unscheduled,
      warnings: plan.warnings,
      settings: ws.settings,
      problems: ws.problems.length ? ws.problems : undefined,
    };
  },
});
