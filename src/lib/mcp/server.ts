import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { loadWorkspace } from "../repo";
import { noArgs, TextResult } from "../ops/define";
import { OPS } from "../ops";
import { CHECKIN_PROMPT, REPLAN_PROMPT, breakdownPrompt, estimatePrompt, projectBreakdownPrompt, workOnTaskPrompt } from "./prompts";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const json = (data: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const text = (value: string): ToolResult => ({ content: [{ type: "text", text: value }] });

async function run(fn: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await fn();
  } catch (err) {
    const message = err instanceof z.ZodError ? z.prettifyError(err) : (err as Error).message;
    return { isError: true, content: [{ type: "text", text: message }] };
  }
}

export function registerPmServer(server: McpServer) {
  // The tools are the ops registry; MCP always acts as the agent.
  for (const op of OPS) {
    server.registerTool(
      op.name,
      { title: op.title, description: op.description, inputSchema: op.input, annotations: op.annotations },
      async (args: Record<string, unknown>) =>
        run(async () => {
          const result = await op.handler(args, { author: "agent" });
          return result instanceof TextResult ? text(result.text) : json(result);
        }),
    );
  }

  // ----------------------------------------------------------------- prompts
  server.registerPrompt(
    "breakdown_project",
    {
      title: "Plan a project",
      description: "Turn a project's goal into milestones with specs, then break each milestone into tasks.",
      argsSchema: z.object({ project_id: z.string().describe("Project code, e.g. PMA.") }),
    },
    async ({ project_id }) => ({
      messages: [{ role: "user", content: { type: "text", text: projectBreakdownPrompt(project_id.trim().toUpperCase()) } }],
    }),
  );

  server.registerPrompt(
    "breakdown_milestone",
    {
      title: "Break down a milestone",
      description: "Turn a milestone spec into small, estimated, dependency-linked tasks.",
      argsSchema: z.object({ milestone_id: z.string().describe("Milestone code, e.g. PMA-M2.") }),
    },
    async ({ milestone_id }) => {
      const ws = await loadWorkspace();
      return {
        messages: [
          {
            role: "user",
            content: { type: "text", text: breakdownPrompt(milestone_id.trim().toUpperCase(), ws.settings.max_task_hours) },
          },
        ],
      };
    },
  );

  server.registerPrompt(
    "estimate_tasks",
    {
      title: "Estimate tasks",
      description: "Three-point estimates for unestimated tasks, calibrated against your history.",
      argsSchema: z.object({ milestone_id: z.string().optional().describe("Limit to one milestone, e.g. PMA-M2.") }),
    },
    async ({ milestone_id }) => {
      const ws = await loadWorkspace();
      const scope = milestone_id
        ? `the open tasks of milestone ${milestone_id.trim().toUpperCase()} that have no estimate`
        : "all open tasks that have no estimate";
      return {
        messages: [{ role: "user", content: { type: "text", text: estimatePrompt(scope, ws.settings.max_task_hours) } }],
      };
    },
  );

  server.registerPrompt(
    "work_on_task",
    {
      title: "Work on a task",
      description: "Pick up a task from its code: read its context, check dependencies, do the work and log time.",
      argsSchema: z.object({ task_id: z.string().describe("Task code, e.g. PMA-M1-T3.") }),
    },
    ({ task_id }) => ({
      messages: [{ role: "user", content: { type: "text", text: workOnTaskPrompt(task_id.trim().toUpperCase()) } }],
    }),
  );

  server.registerPrompt(
    "replan",
    { title: "Replan", description: "Diagnose the schedule and propose a rearrangement.", argsSchema: noArgs },
    () => ({ messages: [{ role: "user", content: { type: "text", text: REPLAN_PROMPT } }] }),
  );

  server.registerPrompt(
    "daily_checkin",
    { title: "Daily check-in", description: "Log yesterday's work and show today's plan.", argsSchema: noArgs },
    () => ({ messages: [{ role: "user", content: { type: "text", text: CHECKIN_PROMPT } }] }),
  );
}
