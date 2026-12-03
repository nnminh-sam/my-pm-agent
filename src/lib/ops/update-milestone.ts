import { z } from "zod";
import { MilestonePatch, loadWorkspace, updateMilestone } from "../repo";
import { defineOp, WRITE } from "./define";
import { milestoneRow } from "./views";

export const updateMilestoneOp = defineOp({
  name: "update_milestone",
  title: "Update milestone",
  description:
    "Change a milestone's title, spec, project, priority, deadline or status. Moving it to another project renumbers it, and its tasks' codes follow. Tasks inherit its priority and deadline; it inherits from its project.",
  input: MilestonePatch.extend({ id: z.string().describe("Milestone code, e.g. PMA-M2 (or its id).") }),
  annotations: { ...WRITE, idempotentHint: true },
  handler: async ({ id, ...patch }) => {
    const milestone = await updateMilestone(id, patch);
    return milestoneRow(milestone, await loadWorkspace());
  },
});
