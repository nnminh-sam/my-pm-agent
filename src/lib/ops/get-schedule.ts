import { z } from "zod";
import { renderSchedule, scheduleFor } from "../planning";
import { loadWorkspace } from "../repo";
import { defineOp, READ, asText } from "./define";

export const getScheduleOp = defineOp({
  name: "get_schedule",
  title: "Get schedule",
  description:
    "Compute the plan from now: day-by-day time blocks, projected finish, deadline risks, unscheduled tasks (with reasons) and warnings (over-estimate, too large).",
  input: z.object({
    days: z.number().int().positive().max(90).optional().describe("Working days to show (default 10)."),
    format: z.enum(["text", "json"]).optional().describe("text (default) is a readable plan; json has every field."),
  }),
  annotations: READ,
  handler: async ({ days = 10, format = "text" }) => {
    const ws = await loadWorkspace();
    const plan = scheduleFor(ws);
    if (format === "json") return { ...plan, days: plan.days.slice(0, days) };
    return asText(renderSchedule(plan, new Map(ws.tasks.map((t) => [t.id, t])), days));
  },
});
