import { z } from "zod";
import { milestoneSummary, scheduleFor } from "../planning";
import { getMilestone, loadWorkspace } from "../repo";
import { defineOp, READ } from "./define";
import { taskRow } from "./views";

export const getMilestoneOp = defineOp({
  name: "get_milestone",
  title: "Get milestone",
  description: "A milestone's spec, estimate rollup, projected finish and all of its tasks.",
  input: z.object({ id: z.string().describe("Milestone code, e.g. PMA-M2 (or its id).") }),
  annotations: READ,
  handler: async ({ id }) => {
    const [milestone, ws] = await Promise.all([getMilestone(id), loadWorkspace()]);
    const plan = scheduleFor(ws);
    return {
      ...milestoneSummary(milestone, ws, plan),
      spec: milestone.body,
      tasks: ws.tasks.filter((t) => t.milestone === milestone.id).map((t) => taskRow(t, ws, plan)),
    };
  },
});
