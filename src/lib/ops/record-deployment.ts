import { z } from "zod";
import { DeploymentInput, recordDeployment } from "../repo";
import { defineOp, WRITE, milestoneArg } from "./define";
import { milestoneAfter } from "./views";

export const recordDeploymentOp = defineOp({
  name: "record_deployment",
  title: "Record deployment",
  description:
    "Record that a milestone reached an environment of its playbook (e.g. dev, staging, prod), with the commit or URL. Environments go in promotion order; skipping one needs a note saying why.",
  input: DeploymentInput.extend({ milestone: milestoneArg, env: z.string().describe("Environment name, e.g. prod.") }),
  annotations: WRITE,
  handler: async ({ milestone, env, ...input }) => await milestoneAfter(await recordDeployment(milestone, env, input)),
});
