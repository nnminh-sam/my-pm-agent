import { z } from "zod";
import { setCheck } from "../repo";
import { defineOp, WRITE, milestoneArg, checkArg, byArg } from "./define";
import { milestoneAfter } from "./views";

export const passCheckOp = defineOp({
  name: "pass_check",
  title: "Pass a check",
  description:
    "Record that a milestone's lifecycle check passed, with evidence (a link, a commit, or one line). Any stage's check can be passed early. advance_stage moves the milestone on once its stage's checks pass.",
  input: z.object({ milestone: milestoneArg, check: checkArg, evidence: z.string().optional(), by: byArg }),
  annotations: WRITE,
  handler: async ({ milestone, check, evidence, by }) => await milestoneAfter(await setCheck(milestone, check, "passed", evidence, by)),
});
