import { z } from "zod";
import { projectSummary, scheduleFor } from "../planning";
import { loadWorkspace } from "../repo";
import { defineOp, READ } from "./define";

export const listProjectsOp = defineOp({
  name: "list_projects",
  title: "List projects",
  description: "Projects with milestone/task counts, estimated/remaining hours, progress and projected finish vs deadline.",
  input: z.object({ include_closed: z.boolean().optional().describe("Include done and cancelled projects.") }),
  annotations: READ,
  handler: async ({ include_closed }) => {
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    return (
      ws.projects
        .filter((p) => include_closed || (p.status !== "done" && p.status !== "cancelled"))
        .map((p) => projectSummary(p, ws, plan))
    );
  },
});
