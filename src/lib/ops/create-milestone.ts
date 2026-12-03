import { NewMilestone, createMilestone, loadWorkspace } from "../repo";
import { defineOp, WRITE } from "./define";
import { milestoneRow } from "./views";

export const createMilestoneOp = defineOp({
  name: "create_milestone",
  title: "Create milestone",
  description:
    "Create a milestone in a project, with a markdown spec. It's numbered within the project (PMA-M3). Break it down afterwards with the breakdown_milestone prompt.",
  input: NewMilestone,
  annotations: WRITE,
  handler: async (input) => {
    const milestone = await createMilestone(input);
    return milestoneRow(milestone, await loadWorkspace());
  },
});
