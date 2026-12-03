import { z } from "zod";
import { setCheck } from "../repo";
import { defineOp, WRITE, milestoneArg, checkArg, byArg } from "./define";
import { milestoneAfter } from "./views";

export const failCheckOp = defineOp({
  name: "fail_check",
  title: "Fail a check",
  description: "Record that a check failed (e.g. review findings), with what failed. It blocks advancing until it passes or is waived.",
  input: z.object({ milestone: milestoneArg, check: checkArg, evidence: z.string().min(1).describe("What failed."), by: byArg }),
  annotations: WRITE,
  handler: async ({ milestone, check, evidence, by }) => await milestoneAfter(await setCheck(milestone, check, "failed", evidence, by)),
});
