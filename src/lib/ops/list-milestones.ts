import { z } from "zod";
import { milestoneSummary, scheduleFor } from "../planning";
import { loadWorkspace, resolve } from "../repo";
import { defineOp, READ } from "./define";

export const listMilestonesOp = defineOp({
  name: "list_milestones",
  title: "List milestones",
  description: "Milestones with task counts, estimated/remaining hours (± σ), progress and projected finish.",
  input: z.object({ project: z.string().optional().describe("Project code, e.g. PMA.") }),
  annotations: READ,
  handler: async (args) => {
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    const project = args.project ? resolve("project", ws.projects, args.project).id : undefined;
    return ws.milestones.filter((m) => !project || m.project === project).map((m) => milestoneSummary(m, ws, plan));
  },
});
