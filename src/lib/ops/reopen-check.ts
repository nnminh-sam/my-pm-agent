import { z } from "zod";
import { setCheck } from "../repo";
import { defineOp, WRITE, milestoneArg, checkArg } from "./define";
import { milestoneAfter } from "./views";

export const reopenCheckOp = defineOp({
  name: "reopen_check",
  title: "Reopen a check",
  description: "Clear a check's recorded result, so it's open again (auto checks go back to being computed).",
  input: z.object({ milestone: milestoneArg, check: checkArg }),
  annotations: WRITE,
  handler: async ({ milestone, check }) => await milestoneAfter(await setCheck(milestone, check, "open")),
});
