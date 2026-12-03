import { z } from "zod";
import { lifecycle } from "../lifecycle";
import { scheduleFor } from "../planning";
import { loadWorkspace, setPlaybookVersion } from "../repo";
import { LifecycleStage } from "../types";
import { defineOp, WRITE } from "./define";

export const setPlaybookVersionOp = defineOp({
  name: "set_playbook_version",
  title: "Pin playbook version",
  description:
    "Pin a project to a stored playbook version (e.g. PMA@1.2.0): to adopt a playbook, upgrade, or roll back. When adopting, `stages` places existing milestones on the lifecycle (milestone code → stage) and puts their status in step. Confirm with the user before re-pinning.",
  input: z.object({
    project: z.string().describe("Project code, e.g. PMA."),
    version: z.string().describe("A stored version, e.g. PMA@1.2.0 (sync_playbook stores one)."),
    stages: z.record(z.string(), LifecycleStage).optional().describe("Milestone code → stage, e.g. { \"PMA-M3\": \"release\" }."),
  }),
  annotations: { ...WRITE, idempotentHint: true },
  handler: async ({ project, version, stages }) => {
    const pinned = await setPlaybookVersion(project, version, stages);
    const ws = await loadWorkspace();
    const result = lifecycle({ ...ws, projects: [{ ...pinned.project, status: "active" }], plan: scheduleFor(ws) });
    return {
      project: pinned.project.code,
      playbook: pinned.project.playbook,
      placed: pinned.milestones.map((m) => `${m.code} → ${m.stage}`),
      warnings: result.warnings,
      next: result.next,
    };
  },
});
