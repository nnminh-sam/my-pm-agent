import { z } from "zod";
import { projectSummary, scheduleFor } from "../planning";
import { ProjectPatch, loadWorkspace, updateProject } from "../repo";
import { defineOp, WRITE } from "./define";

export const updateProjectOp = defineOp({
  name: "update_project",
  title: "Update project",
  description:
    "Change a project's title, code, description, priority, deadline or status. A new code renames every milestone and task code in the project. Setting status to on_hold, done or cancelled takes all its tasks off the schedule.",
  input: ProjectPatch.extend({ id: z.string().describe("Project code, e.g. PMA (or its id).") }),
  annotations: { ...WRITE, idempotentHint: true },
  handler: async ({ id, ...patch }) => {
    const project = await updateProject(id, patch);
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    return {
      project: projectSummary(project, ws, plan),
      schedule: { finish: plan.finish, total_hours: plan.total_hours, at_risk: plan.at_risk },
    };
  },
});
