import { lifecycle, type MilestoneLifecycle } from "../lifecycle";
import { scheduleFor } from "../planning";
import { loadWorkspace, type Workspace } from "../repo";
import type { ScheduleResult } from "../scheduler";
import type { Milestone, Project, Task } from "../types";

/** Records are shown by code, then id; references to other records by code (agents can pass either back). */
export function taskRow(t: Task, ws: Workspace, plan?: ScheduleResult) {
  const slot = plan?.tasks.find((s) => s.id === t.id);
  const code = (id: string) => ws.tasks.find((x) => x.id === id)?.code ?? id;
  return {
    code: t.code,
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    milestone: ws.milestones.find((m) => m.id === t.milestone)?.code ?? t.milestone,
    estimate: t.estimate,
    estimate_range: t.estimate_range,
    spent: t.spent || undefined,
    deadline: t.deadline,
    not_before: t.not_before,
    depends_on: t.depends_on.length ? t.depends_on.map(code) : undefined,
    tags: t.tags.length ? t.tags : undefined,
    prs: t.prs.length ? t.prs : undefined,
    order: t.order,
    scheduled: slot ? `${slot.start.date} ${slot.start.time} → ${slot.end.date} ${slot.end.time}` : undefined,
    late_days: slot?.late_days || undefined,
    not_scheduled: plan?.unscheduled.find((u) => u.id === t.id)?.reason,
  };
}

export function milestoneRow({ code, id, body, ...m }: Milestone, ws: Workspace) {
  return { code, id, ...m, project: ws.projects.find((p) => p.id === m.project)?.code ?? m.project, spec: body };
}

export function projectRow({ code, id, body, ...p }: Project) {
  return { code, id, ...p, description: body };
}

/** What changed for the plan as a whole — returned after every write so the agent sees the impact. */
export function impact(ws: Workspace, ids: string[]) {
  const plan = scheduleFor(ws);
  return {
    plan,
    summary: {
      finish: plan.finish ? `${plan.finish.date} ${plan.finish.time}` : undefined,
      total_hours: plan.total_hours,
      at_risk: plan.at_risk,
      not_scheduled: plan.unscheduled.filter((u) => ids.includes(u.id)),
    },
  };
}

/**
 * A milestone's lifecycle as the tools show it: the current stage's checks, plus any other check with a recorded
 * result (evidence can come early); every check is in get_lifecycle's `checks` count. Done milestones stay short.
 */
export function lifecycleRow(m: MilestoneLifecycle) {
  const { checks, ...rest } = m;
  if (m.status === "done" || m.status === "cancelled") {
    return { code: m.code, title: m.title, status: m.status, stage: m.stage, environments: m.environments };
  }
  return { ...rest, checks: checks.filter((c) => c.stage === m.stage || c.result) };
}

/** The milestone's lifecycle after a write, so the agent sees what's open and what's next. */
export async function milestoneAfter(milestone: Milestone) {
  const ws = await loadWorkspace();
  const project = ws.projects.find((p) => p.id === milestone.project)!;
  const result = lifecycle({ ...ws, projects: [{ ...project, status: "active" }], plan: scheduleFor(ws) });
  const view = result.projects[0]?.milestones.find((m) => m.id === milestone.id);
  return view ? lifecycleRow(view) : { code: milestone.code, stage: milestone.stage, status: milestone.status };
}
