import { z } from "zod";
import { lifecycle, projectChecks } from "../lifecycle";
import { scheduleFor } from "../planning";
import { loadWorkspace, resolve } from "../repo";
import { defineOp, READ } from "./define";
import { lifecycleRow } from "./views";

export const getLifecycleOp = defineOp({
  name: "get_lifecycle",
  title: "Project lifecycle",
  description:
    "One project's lifecycle: its pinned playbook version, environments, warnings, and each milestone's stage, open checks, the current stage's checks (state, source, evidence), environments reached and next action. Done milestones are summarized.",
  input: z.object({ project: z.string().describe("Project code, e.g. PMA (or its id).") }),
  annotations: READ,
  handler: async ({ project }) => {
    const ws = await loadWorkspace();
    const p = resolve("project", ws.projects, project);
    const result = lifecycle({ ...ws, projects: [{ ...p, status: "active" }], plan: scheduleFor(ws) });
    const view = result.projects[0];
    if (!view) return { code: p.code, status: p.status, playbook: p.playbook, warnings: result.warnings };
    const version = ws.playbooks.find((v) => v.ref === view.playbook)!;
    return {
      ...view,
      status: p.status,
      checks: projectChecks(version.definition, version.ref, p.detectors).length,
      milestones: view.milestones.map(lifecycleRow),
    };
  },
});
