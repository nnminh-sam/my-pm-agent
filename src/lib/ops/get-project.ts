import { z } from "zod";
import { milestoneSummary, projectSummary, scheduleFor } from "../planning";
import { getProject, loadWorkspace } from "../repo";
import { defineOp, READ } from "./define";

export const getProjectOp = defineOp({
  name: "get_project",
  title: "Get project",
  description: "A project's description, rollup, projected finish and a summary of each of its milestones.",
  input: z.object({ id: z.string().describe("Project code, e.g. PMA (or its id).") }),
  annotations: READ,
  handler: async ({ id }) => {
    const [project, ws] = await Promise.all([getProject(id), loadWorkspace()]);
    const plan = scheduleFor(ws);
    return {
      ...projectSummary(project, ws, plan),
      description: project.body,
      milestone_list: ws.milestones.filter((m) => m.project === project.id).map((m) => milestoneSummary(m, ws, plan)),
    };
  },
});
