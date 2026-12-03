import { z } from "zod";
import { advanceStage } from "../repo";
import { LIFECYCLE_STAGES } from "../types";
import { defineOp, WRITE, milestoneArg } from "./define";
import { milestoneAfter } from "./views";

export const advanceStageOp = defineOp({
  name: "advance_stage",
  title: "Advance stage",
  description:
    "Move a milestone to its next lifecycle stage (idea → spec → design → plan → build → verify → release → learn → done, or maintain after learn when the retro proposed playbook changes). Refused while the current stage has open or failed checks: pass or waive them first. `to` can also be an earlier stage, to send it back.",
  input: z.object({
    milestone: milestoneArg,
    to: z.enum([...LIFECYCLE_STAGES, "done"]).optional().describe("Default: the next stage (after learn: done)."),
  }),
  annotations: WRITE,
  handler: async ({ milestone, to }) => await milestoneAfter(await advanceStage(milestone, to)),
});
