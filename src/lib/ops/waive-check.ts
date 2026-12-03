import { z } from "zod";
import { setCheck } from "../repo";
import { defineOp, WRITE, milestoneArg, checkArg, byArg } from "./define";
import { milestoneAfter } from "./views";

export const waiveCheckOp = defineOp({
  name: "waive_check",
  title: "Waive a check",
  description:
    "Skip a check for this milestone, with the reason (kept on the record). Use it when a check doesn't apply; confirm with the user before waiving checks they care about.",
  input: z.object({ milestone: milestoneArg, check: checkArg, reason: z.string().min(1), by: byArg }),
  annotations: WRITE,
  handler: async ({ milestone, check, reason, by }) => await milestoneAfter(await setCheck(milestone, check, "waived", reason, by)),
});
